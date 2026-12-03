/**
 * Pack 3 (`검은방 3` / Room of Prey 3) canonical entry & host mount (`E5`, Phase 2C Wave 2).
 *
 * Extracted from `src/app.js` onto the shared `host-shell.js` contract so `?game=3`
 * boots lazily via dynamic `import()` without loading Packs 1, 2, 4, 5, or 6.
 * Preserves the Pack 3 `html[data-pack]` omission contract (`setDataPack: false`),
 * all ARM `@0x...` annotations, and all `roomofprey3.*` / `rop3:offline:rankings:v1`
 * storage keys.
 */

import { createPackPlugin } from '../../platform/contracts/pack-plugin.js';
import { createHostShell, navigateToPackSelector } from '../../platform/shell/host-shell.js';
import { BoundedAssetCache, PACK_MEMORY_BUDGETS } from '../../platform/adapters/resource-scope.js';
import { ROP3_DESCRIPTOR, ROP3_HUD_DESCRIPTOR } from './descriptor.js';
import { applyRoP3Patch, createRoP3PatchPolicy, getActiveRoP3PatchPolicy } from './core/patches/policy.js';
import { ROP3_PACK } from '../../game/registry.js';
import { Renderer } from '../../render/renderer.js';
import { attachRop3Display } from '../../render/rop1-display.js';
import { siteBaseFromUrl } from '../../resources/assets.js';
import { LOGICAL_WIDTH, LOGICAL_HEIGHT } from '../../resources/maps.js';
import { createGestureGate } from '../../ui/gesture-gate.js';

import { createRoP3Boot, rop3DialoguePageView, rop3DialogueAdvance } from './core/boot.js';
import { createRoP3HostAdapters, createRoP3RunDriver, wireRoP3CashCursor } from './ui/index.js';
import { rop3MenuEntryAllows, rop3ItemLeafKey } from './ui/menu.js';
import { projectProfileSave, applyProfileSave } from './ui/saves.js';
// [p3-G3] room-idle-keyboard-inert: the native Cursor_moveAndCheck dir codes
// (GameFrame_KeyProc @0x50ed8 pairs -1/'2'->UP, -2/'8'->DOWN, -3/'4'->LEFT,
// -4/'6'->RIGHT — frames.js carries the table).
// [p3-G3] no-incsavecnt-on-save: GameData_incSaveCnt @0x4f0fc (cap 0x1D,
// setMissionSwitch(6,1) @0x4eda4 at exactly 30) runs through the session's
// incSaveCnt seam inside the manual saveType(0) write.
import {
  incSaveCntRoP3, incInvenCntRoP3, incTimeLCntRoP3, foldPlaytimeForSaveRoP3,
  createRoP3PlayClock, playtimeStartRoP3, playtimeAdvanceRoP3, playtimePauseRoP3,
  createRoP3MissionPop, pushRoP3MissionPop, stepRoP3MissionPop, setMissionSwitchRoP3,
  isCollItemRop3,
} from './core/saves.js';
import {
  nbMissionOpen, nbMissionKey, nbMissionTap, describeRoP3MissionNative,
  nbMiniMapOpenNative, nbMiniMapKey, nbMiniMapTap, describeRoP3MiniMapNative, ROP3_MINIMAP_RES_HOLDERS, rop3NotebookText,
  nbCountEnableChar, nbIsNotShowHeroChar, nbCharSpriteIds, nbCharOpen, nbCharKey, nbCharTap, describeRoP3CharMenuNative,
  nbCharInfoOpen, nbCharInfoKey, nbCharInfoTap, describeRoP3CharInfoNative,
  nbCharDscSelect, nbCharDscKey, nbCharDscTap, describeRoP3CharDscNative,
  nbKeywordOpen, nbKeywordKey, nbKeywordTap, describeRoP3KeywordNative,
  nbKeywordDscSelect, nbKeywordDscKey, nbKeywordDscTap, describeRoP3KeywordDscNative,
  nbTimeLineOpen, nbTimeLineKey, nbTimeLineRelease, nbTimeLineTap, describeRoP3TimeLineNative,
  nbChangeCmEff, nbKeyLeftRight, rop3HfGetWidth, rop3TextByteLen, ROP3_SHOW_CHAR_IDX,
  rop3CatalogTextBytes, rop3NativeWrap,
  nbCollCreate, nbCollOpen, nbCollKey, nbCollTap, nbCollProc, describeRoP3CollMainNative,
  nbEndingOpen, nbEndingKey, nbEndingTap, describeRoP3EndingNative, nbEndDscSelect, nbEndDscKey, nbEndDscTap, describeRoP3EndDscNative,
  nbKeywordLatchAfterPress, nbKeywordHoldFrame, nbTimeLineLatchAfterPress, nbTimeLineHoldFrame,
} from './render/notebook.js';
import { rope3LineCount, layoutRoP3HfText, drawRoP3Page } from './render/text.js';
import * as rop3CatNs from './resources/catalogs.js';
// [rop3-host-r4]
import { createYesNo, tapYesNo } from './ui/popup.js';
import { loadTouchLayouts, createRoP3Stu, TOUCH_PRESS } from './resources/touch-layout.js';
// [rop3-host-r4]
import {
  describeHudBandDraw, paintRoP3HudBand,
  describeHudTitleBannerDraw, paintRoP3HudTitleBanner, // [p3-G2] GameFrame_drawTitle @0x4f978
  createRoP3TitleBannerCellState, rop3TitleBannerDrawCell, commitRoP3TitleBannerCell,
  describeHudSituationDraw, ROP3_HUD_SITU, // [P3-C23] GameFrame_drawGameSituation @0x50ac8
  describeChapterClock, paintChapterClock,
  ROP3_HUD_ACT_TO_KEY,
} from './render/hud.js';
import { loadShellTexts } from './resources/texts.js';
import { describeRoP3MissionPopDraw, paintRoP3MissionPop } from './render/missionpop.js';
import { validateRoP3GameOverSprite } from './render/gameover.js';
import { rop3TimeToChar } from './render/startconfirm.js';
import {
  createGmUiMachine, createPaperMachine, gameMenuActOutcome, gameMenuTabSnap, tabStripHitMap, isMovingPaperMot, rop3HelpPageScroll, isMovableSelect,
  PAPER_OPEN_MOTIONS, ROP3_GM_TABS, rop3HelpKey, rop3HelpTap, ROP3_HELP_TD_PAGE_OUT, ROP3_GM_TD_PAGES,
  describeRoP3SysLeaf, describeGameMenuTitleNative, describeRoP3QuitLeaf, describeRoP3HelpLeaf,
} from './render/menu.js';
import {
  ROP3_OPTION_FIRST, ROP3_OPTION_SPEED, createRoP3OptState, rop3OptOpenMain, rop3OptKey, rop3OptTap, ROP3_OPT_TD_PAGES_OUT,
} from './render/optmenu.js';
import { rop3QmOpen, rop3QmKey, rop3QmTap, rop3QmSetState, rop3QmCount, ROP3_QM_TD_PAGES } from './render/quickmenu.js';
import {
  missionTapOutcome, miniMapTapOutcome, ROP3_MISSION, ROP3_SYS_ROWS,
  charTapOutcome, leafPagePlan, ROP3_QUITGAME_TAP,
} from './render/secondary.js';
import { endingTapOutcome, endingHitAct } from './render/collection.js';
import {
  loadRoP3Catalogs, getCharName, getKeywordSubect, getKeywordCategory, getMissionTitle,
  getRoP3ItemName, getRoP3ItemDsc, getCharJob, getProfileSubect,
  getTimeLineDsc, getEndTitle, getEndSection, getGoalPanel,
  getRoP3RoomTitleNative, miniMapFloor,
} from './resources/catalogs.js';
import {
  getSwitchMissionRop3, getSwitchKeywordRop3, setSwitchKeywordRop3, getSwitchEventRop3, getSwitchPassCharRop3,
  getSwitchCharRop3, getSwitchProfileRop3, setSwitchProfileRop3, rop3MiniMapIdxS8,
} from './core/state.js';
import {
  createMiniGame as createRoP3MiniGame, disposeMiniGame as disposeRoP3MiniGame,
  miniKeyPressed as rop3MiniKeyPressed, miniKeyReleased as rop3MiniKeyReleased,
  miniTouch as rop3MiniTouch, miniFrame as rop3MiniFrame, timerRemaining as rop3MiniTimerRemaining,
  miniPauseTimer,
  artRecord as artRecordRoP3, imbRecord as imbRecordRoP3,
  KEY as ROP3_MG_KEY, POPUP as ROP3_MG_POPUP,
  SUC_SWITCH as ROP3_MG_SUC_SWITCH, FAIL_SWITCH as ROP3_MG_FAIL_SWITCH,
} from './core/minigames/index.js';
import { stuPagesForSlot as rop3MiniStuPages, pointTimePressKey as rop3MiniPointTimeKey } from './core/minigames/touch.js';
import {
  describeRoP3MinigameDraw, validateRoP3MinigameArt, paintRoP3Minigame, warmRoP3MinigameArt,
} from './render/minigame.js';
import {
  rop3MapViewRect, rop3CameraState,
  spriteCollisionRectRoP3,
  hitTestRoP3, worldInputEnabledRoP3,
  ROP3_EDGE_NONE, ROP3_TRIGGER_OK, ROP3_TRIGGER_ENTRY,
} from './core/cursor.js';
import * as ROP3W from './core/world.js'; // [rop3-parity-room] native camera/cursor blocks
import { parseSpriteRecord3 } from './render/sprite.js';
import { rop3RoomSpritePair } from './resources/sprites.js';

export { ROP3_DESCRIPTOR, ROP3_HUD_DESCRIPTOR };

async function fetchJson(path) {
  const url = new URL(`${ROP3_DESCRIPTOR.dataBase}${path}`, location.href);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`자료를 불러오지 못했습니다: ${path}`);
  return response.json();
}

// v6 lambda188 @0x3cea8: readiness/pause is checked at guest delivery.
// This helper is also used inside queued input, not just at DOM ingress.
function hostKeyDeliveryAllowed(hidden = false, ready = true) {
  return ready && !hidden && (typeof document === 'undefined' || document.hidden !== true);
}

/**
 * RoP3 in-event left-softkey SKIP zone on the 240x400 logical framebuffer
 * (EventMgr_checkTouchPoint @0x49878, inclusive on all four edges @0x6dd80:
 * x 0..51, y lcdH-20..lcdH-2 — DERIVED from the live LCD height, never the
 * baked 380..398 which is correct on exactly one 400-tall screen). A touch inside emits key 0x23 (SoftKey1 @0x6de58
 * -> checkEventSkipKey @0x6deec -> session.setSkipEvent(true)). This is NOT
 * the dead MainFrame_checkPointSoftKey @0x6df20 pair (zero native
 * references, deliberately not ported — errata §4) and NOT the in-room
 * T_D_IG page-0 act 15006 zone ((0,374)-(48,400) -> 0x2a): zone ownership
 * follows the input owner (event surface vs room), never a priority order.
 */
export function rop3SkipZone(lcdW = LOGICAL_WIDTH, lcdH = LOGICAL_HEIGHT) {
  return Object.freeze({ x0: 0, x1: 51, y0: lcdH - 20, y1: lcdH - 2 });
}

export function isRoP3SkipPoint(x, y, lcdW = LOGICAL_WIDTH, lcdH = LOGICAL_HEIGHT) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const z = rop3SkipZone(lcdW, lcdH);
  return x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1;
}

/**
 * RoP3 skip-entry predicate (EventMgr_KeyPressed 0x49740 pair): true while a
 * skippable event wait owns input, so the SKIP-zone tap / '#' key may set
 * _bSkipEvent. Room idle, select/popup/minigame/terminal waits and an
 * already-held skip never enter here. Pure over inputs for host regressions.
 * The movie/title banner is NOT excluded: the native 0x23 arm at
 * 0x49740..0x49778 tests only the skip byte (@0x49664), the event step
 * ([em+0x503]==0xff @0x49754) and the battle-text byte (@0x49760); an op62
 * banner leaves all three passing, so the next tickMovie frees it
 * (EventMgr_movieSkip case 0x3e @0x49ba8..@0x49bbc stores -1 at [em+0x41c]).
 */
export function rop3SkipEntryAllows(snap) {
  if (!snap || snap.error) return false;
  if (snap.skipping === true) return false;
  if (snap.wait === null || snap.wait === undefined) return false;
  switch (snap.wait) {
    case 'select':
    case 'popup':
    case 'minigame':
    case 'gameover':
    case 'credits':
    case 'blocked':
      return false;
    default:
      break;
  }
  return true;
}

function resolveBootPatchPolicy(options = {}) {
  if (options?.policy && typeof options.policy.isEnabled === 'function') return options.policy;
  let mode = options?.patchMode ?? null;
  if (!mode) {
    const search = options?.search ?? (typeof location !== 'undefined' ? location.search : '');
    if (typeof search === 'string' && search.length > 0) {
      const qs = new URLSearchParams(search);
      const param = qs.get('patchMode');
      if (param === 'strict-original' || param === 'patched') mode = param;
    }
  }
  if (mode || options?.overrides || options?.onPatchFired) {
    return createRoP3PatchPolicy({
      mode: mode ?? getActiveRoP3PatchPolicy().mode,
      overrides: options?.overrides ?? null,
      onPatchFired: options?.onPatchFired ?? null,
    });
  }
  return getActiveRoP3PatchPolicy();
}

function createRoP3PatchGate(policy) {
  return function rop3PatchEnabled(id, site, detail = null) {
    const enabled = policy.isEnabled(id);
    if (enabled && site) policy.patchFired({ id, site, detail });
    return enabled;
  };
}

function resolveBootPatchGate(options = {}) {
  const policy = resolveBootPatchPolicy(options);
  return { policy, isOn: createRoP3PatchGate(policy) };
}

function attachPolicyToRoP3Session(session, policy, canvas) {
  if (session) {
    session.patchPolicy = policy;
    if (session.world3) session.world3.policy = policy;
    if (session.evtFx) session.evtFx.policy = policy;
  }
  canvas.dataset.game = '3';
  canvas.dataset.rop3PatchMode = policy.mode;
}

function rop3ShowPeriodWithPolicy(host, optionCells, speedTable, started, currentMs) {
  if (!host?.patchOn?.('ROP3-B19', 'rop3OnAppShow:frameRate')) return 50;
  if (!started || typeof optionCells !== 'function' || !speedTable) return currentMs;
  return Math.trunc(1000 / (speedTable[optionCells()[6]] ?? 19));
}

function rop3ShowCallbackWithPolicy(host, shell, isMinigameLoading, isCharMenu, started) {
  if (isMinigameLoading) return 'null';
  if (!started && isCharMenu && host?.patchOn?.('ROP3-B25', 'index:charMenuShowSilent')) return 'null';
  const leafKind = shell?.titleLeaf?.kind;
  const outGameResume = !started && (leafKind === 'help' || leafKind === 'opt')
    && Boolean(host?.patchOn?.('ROP3-B22', 'rop3OnAppShow:outGameBgm'));
  if (isCharMenu || outGameResume) return 'sm';
  return started ? 'gamesm' : 'null';
}

function attachRoP3HostPolicyHelpers(rop3Host, patchOn, getOptCells, speedTable, getShell, getStarted, getFramePeriod) {
  rop3Host.patchOn = patchOn;
  rop3Host.showFramePeriodMs = () => rop3ShowPeriodWithPolicy(rop3Host, getOptCells, speedTable, getStarted(), getFramePeriod());
  rop3Host.showAudioCallback = (isMinigameLoading, isCharMenu) => rop3ShowCallbackWithPolicy(rop3Host, getShell(), isMinigameLoading, isCharMenu, getStarted());
  rop3Host.nbTouchBank = (nb) => {
    const outOfGame = !getStarted() || (!getShell()?.menu && !nb?.tl?.quick);
    if (outOfGame && !patchOn('ROP3-B08', 'rop3NbTap', { view: nb?.view })) return 'td/T_D_MM';
    return 'td/T_D_GM';
  };
}

function clampRoP3ClockDelta(delta, policy) {
  if (!Number.isFinite(delta)) return delta;
  if (delta >= 0) return delta;
  return applyRoP3Patch(policy, 'ROP3-B24', 'index:monotonicClockClamp', { delta }) ? 0 : delta;
}

function countRop3OptPlayBg(calls) {
  let n = 0;
  for (const c of calls) {
    if (c && c[0] === 'SM_PlayBg') n += 1;
  }
  return n;
}

function handleBlockedSaveTouch(saves, policy) {
  if (applyRoP3Patch(policy, 'ROP3-B29', 'index:blockedSaveTapDismiss', {})) {
    try {
      const r = saves.handleKey('OK');
      if (r && r.closed === true) return 'quicksave:ok-close';
    } catch { return 'quicksave:blocked-ignore'; }
    return 'quicksave:ok-close';
  }
  return 'quicksave:blocked-ignore';
}

function shouldSkipRop3CleanupFrame(type, wait, policy) {
  if (type !== 4) return false;
  if (wait === 'gameover') return false;
  return applyRoP3Patch(policy, 'ROP3-B29', 'index:skipNonDeathCleanupFrame', { wait: wait ?? null });
}

function resetRop3PlayClockPause(clock, policy) {
  if (!applyRoP3Patch(policy, 'ROP3-B29', 'index:resetPlayClockPauseOnLoad', {})) return;
  clock.paused = 0;
}

function syncRoP3CharTouchPage(nb, cs, policy, out) {
  if (out !== 'move') return false;
  if (!applyRoP3Patch(policy, 'ROP3-B28', 'index:syncCharTouchPage', {})) return false;
  if (nb && nb.char && nb.char.mm) nb.charTouchPage = nb.char.mm.cur >= nb.char.mm.perPage ? 5 : 4;
  if (cs && cs.char && cs.char.mm) cs.charTouchPage = cs.char.mm.cur >= cs.char.mm.perPage ? 0x11 : 0x10;
  return true;
}

function syncRoP3KdscTouchPage(nb, cs, policy, out) {
  if (out !== 'imgclose') return false;
  if (!applyRoP3Patch(policy, 'ROP3-B28', 'index:syncKdscTouchPage', {})) return false;
  if (nb) nb.kdscTouchPage = 0xa;
  if (cs) cs.kdscTouchPage = 0xb;
  return true;
}

function guardKdscAct15000Pages(nb, policy) {
  if (!nb || nb.view !== 'keyword') return;
  if (nb.kdscTouchPage === 0xb) {
    nb.kwTouchPages = [0xa];
    return;
  }
  if (!applyRoP3Patch(policy, 'ROP3-B28', 'index:kdscAct15000PageGuard', { page: nb.kdscTouchPage })) nb.kwTouchPages = [0xa];
}

function recoverGatedItemPause(out, session, policy) {
  if (out !== 'gated') return;
  if (!applyRoP3Patch(policy, 'ROP3-B26', 'index:key33GatedSkipPause', {})) return;
  try { session?.pauseRoP3Timers?.(false); } catch { /* expected: session pause seam optional in minimal harnesses */ }
}

/** GAME-PACK 3 in-game boot (pack-scoped, `?game=3`): mount the RoP3 boot
 *  controller (`src/packs/rop3/core/boot.js`) and wire the host adapters
 *  (`src/packs/rop3/ui/index.js`). Omits `html[data-pack]` (`setDataPack: false`). */
async function startRoP3(hostShell = null, options = {}) {
  const { policy: rop3PatchPolicy, isOn: rop3PatchEnabled } = resolveBootPatchGate(options);
  const host = hostShell ?? createHostShell({ pack: ROP3_PACK, setDataPack: false });
  const {
    canvas,
    startBtn,
    newcycleBtn,
    gate,
    issueRequest,
    notify,
    reportError,
    shouldSkipVisibleBlurForFocusLoss,
    bindPackHostInput,
    setMarginTapHandler,
    eventLogicalPoint,
    clampTouchToFrame,
    isPrimaryPointerButton,
    isEditableKeyTarget,
  } = host;
  const renderer = new Renderer(canvas, { nativeRgb565Presentation: false, assetLoadTimeoutMs: 0, maxCacheBytes: PACK_MEMORY_BUDGETS[3] });
  const sessionAbort = typeof AbortController === 'function' ? new AbortController() : null;
  const listenerOpts = sessionAbort ? { signal: sessionAbort.signal } : undefined;
  const captureOpts = sessionAbort ? { capture: true, signal: sessionAbort.signal } : true;
  let rop3Display = null;
  const token = issueRequest();
  let rop3PendingMainMenuHandoff = null;
  try {
    notify('검은방 3 자료를 불러오는 중…');
    const rop3 = await createRoP3Boot({
      renderer,
      fetchJson,
      href: location.href,
      setStatus: (message) => notify(message),
      splash: true, // native boot: EA828Frame -> EAFrame logo -> Title (LoadFrame lw1/2)
    });
    if (!gate.isCurrent(token)) return;
    // Cursor_initValue @0x372d8 reads GameData_getCashSwitch(0). Install the
    // host cash reader BEFORE any run can load a map (MainFrame_Initialize
    // @0x6e704 loads the same c_d bank); `rop3Host` is wired below.
    rop3.session.world3Hooks.cashSwitch = () => {
      try { return rop3Host?.saves?.loadCashData?.()?.cash?.[0] ?? 0; } catch { return 0; }
    };
    attachPolicyToRoP3Session(rop3.session, rop3PatchPolicy, canvas);
    // libmidas_bridge.so 0x1a9e34: one 240x400 framebuffer at the float32
    // scaled size, from the truncated integer origin. Packs 1 and 2 keep
    // their own presenters; this call runs only on the pack-3 boot.
    rop3Display = attachRop3Display(canvas);
    // MC_knlCurrentTime seam: every REAL pack-3 draw samples the native
    // integer wall clock (ParticleOnIdle @0x85a78/@0x85f40 bl 0x938e4), so an
    // extra draw inside one native frame (GameMenu_OnMsgOpen @0x59160) or an
    // input-only repaint is never charged a frame period it did not spend.
    // ORIGINAL-BUG P3-S18-R2-07: the original particle timers follow the non-monotonic wall clock, so a correction jumps or rewinds particle age/emission.
    try { rop3.session.setParticleWallClock(() => rop3WallNow()); } catch { /* VM seam best-effort */ }
    // [S18-08] GameFrame_TimerOn/drawTimer and the minigame TimerSet/Pause
    // sample MC_knlCurrentTime separately at each native call boundary; the VM
    // keeps the same integer wall source for those samples.
    try { if (typeof rop3.session.setWallClock === 'function') rop3.session.setWallClock(() => rop3WallNow()); } catch { /* VM seam best-effort */ }
    canvas.dataset.rop3State = 'title';
    canvas.dataset.rop3VmState = 'title';
    // S07-V01: onStartApp @0x84e8c initialises GameInfo without rendering; scheduled callbacks 1..71 own GameInfo frames.
    // ---- shell records: decoded td/ touch layouts + t/ text banks ----
    // ---- d/DI_* catalogs: the leaf/collection content source ----
    // Fetch splash art, shell records, and catalogs concurrently (BR-04).
    let rop3TouchLayouts = null;
    let rop3Content = null;
    let rop3Catalogs = null;
    await Promise.all([
      typeof rop3.prepareSplash === 'function' ? rop3.prepareSplash() : Promise.resolve(),
      fetchJson('shell-records.json').then((shell) => {
        rop3TouchLayouts = loadTouchLayouts(shell);
        rop3Content = { textBanks: loadShellTexts(shell).banks };
      }).catch((error) => {
        canvas.dataset.rop3ShellError = String(error?.message ?? error);
      }),
      fetchJson('catalogs.json').then((doc) => {
        rop3Catalogs = loadRoP3Catalogs(doc);
      }).catch((error) => {
        canvas.dataset.rop3CatalogError = String(error?.message ?? error);
      }),
    ]);
    if (!gate.isCurrent(token)) return;
    canvas.dataset.rop3Map = String(rop3.mapId);
    canvas.dataset.rop3VmMap = String(rop3.mapId);
    if (startBtn) startBtn.hidden = true;
    if (newcycleBtn) newcycleBtn.hidden = true;
    // ---- item-leaf tables (I1): the boot-loaded served content's mix slots
    // (`Item_setMergedItem @0x6a04c`, 4 mix halfwords per item — the
    // @0x69e98..@0x69ed4 pair-check walk), the recipe rows (in0/in1/result0/
    // result1 — the four halfwords the check compares) and the disassembly
    // rows (mixCount @0x6a830 col1/col2 outputs). The item drivers never read
    // a catalog: the LEAF resolves the held item's rows here and hands them
    // down; absent => merge/disasm fail closed per publish, never guessed.
    const rop3ItemData = (() => {
      const c = rop3.pack3.contentJson;
      if (!c || !Array.isArray(c.items) || !Array.isArray(c.recipes)) return null;
      return {
        itemById: new Map(c.items.map((r) => [r.id, r])),
        recipeById: new Map(c.recipes.map((r) => [r.id, r])),
        disasmById: new Map((c.disassembly ?? []).map((r) => [r.id, r])),
      };
    })();
    let rop3HostArt = null;
    let rop3HostArtPromise = null;
    async function loadRoP3RecordImage(name) {
      const record = rop3.pack3.manifest.recordByName.get(name);
      if (!record) throw new Error(`rop3 host art: missing manifest record ${name}`);
      const image = rop3.pack3.manifest.imageById.get((record.imageIds ?? [])[0]);
      if (!image) throw new Error(`rop3 host art: ${name} has no image`);
      return renderer.loadImage(image.src, image.format);
    }
    /** Every staged child of a multi-image gbm record, in manifest (child)
     *  order — the pack convention the gbm painters index by. A record with
     *  no images throws (fail closed, like the single-image loader above). */
    async function loadRoP3RecordImages(name) {
      const record = rop3.pack3.manifest.recordByName.get(name);
      if (!record) throw new Error(`rop3 host art: missing manifest record ${name}`);
      const ids = record.imageIds ?? [];
      if (ids.length === 0) throw new Error(`rop3 host art: ${name} has no images`);
      return Promise.all(ids.map((id) => {
        const image = rop3.pack3.manifest.imageById.get(id);
        if (!image) throw new Error(`rop3 host art: ${name} child has no image`);
        return renderer.loadImage(image.src, image.format);
      }));
    }
    /** Parsed `s/` sprite record from the staged sprite JSON (fail closed:
     *  a missing payload is a bundle error, never a silently blank sprite). */
    function loadRoP3SpriteRecord(name) {
      const raw = (rop3.pack3.spritesJson?.sprites ?? []).find((item) => item.name === name && item.payloadHex);
      if (!raw) throw new Error(`rop3 host art: missing sprite payload ${name}`);
      return parseSpriteRecord3(
        Uint8Array.from(String(raw.payloadHex).match(/../g) ?? [], (h) => Number.parseInt(h, 16)),
        raw.name,
      );
    }
    let rop3StimerArt = null;
    let rop3StimerArtLoading = false;
    function rop3StimerImage() {
      if (!rop3StimerArt && !rop3StimerArtLoading) {
        rop3StimerArtLoading = true;
        loadRoP3RecordImage('i/IMG_STIMER').then((im) => { rop3StimerArt = im; }).catch(() => {});
      }
      return rop3StimerArt;
    }
    async function buildRoP3HostArt() {
      const [
        titleGra, grade12, eaImg, goGra, mgrTitle, mgrPress,
        mgrGui, mgrCm, mgrGm, mgrQuick, mgrTitleSpr, titleBack, mgrTimer, mgrGov,
      ] = await Promise.all([
        loadRoP3RecordImage('i/IMG_TITLE_GRA'),
        loadRoP3RecordImage('i/IMG_GRADE_12'),
        loadRoP3RecordImage('i/IMG_EA'),
        loadRoP3RecordImage('i/IMG_GO_GRA'),
        loadRoP3RecordImage('i/MGR_TITLE'),
        loadRoP3RecordImage('i/MGR_PRESS'),
        loadRoP3RecordImages('i/MGR_GUI'),
        loadRoP3RecordImages('i/MGR_CM'),
        loadRoP3RecordImages('i/MGR_GM'),
        loadRoP3RecordImages('i/MGR_QUICK'),
        loadRoP3RecordImages('i/MGR_TITLESPR'),
        loadRoP3RecordImage('i/IMG_TITLEBACK'),
        loadRoP3RecordImages('i/MGR_TIMER'),
        loadRoP3RecordImages('i/MGR_GOV'),
      ]);
      const banks = {
        'i/IMG_TITLE_GRA': [titleGra],
        'i/IMG_GRADE_12': [grade12],
        'i/IMG_EA': [eaImg],
        // GameOver drawGra strip: the 18x137 tile the fail-closed paint
        // reads as banks['i/IMG_GO_GRA'] (a BARE image — the committed
        // paintRoP3GameOverPlan reads .width/.height off the slot, never an
        // array; a missing record throws here at bundle build, never a
        // silently blank gameover).
        'i/IMG_GO_GRA': goGra,
        // Sprite-op containers for the shell plans (the sprite renderer is
        // drawSpriteCell3 in src/packs/rop3/render/sprite.js; the raw container cell
        // is real RoP3 art, never invented).
        TITLE: [mgrTitle],
        PRESS: [mgrPress],
        // [rop3-host-r4]
        // HUD band chrome: every staged i/MGR_GUI gbm child in manifest order
        // (GameFrame_drawUIBack @0x507f8 draws the _cGUIImage strip, name
        // literal @0x9ff50, rec 82, 31 children). The frame-loop band painter
        // indexes this array by the plan's child. i/MGR_GM (rec 78, _cGMImage
        // @0xbcc14) is a DIFFERENT bank kept for the GameMenu captions
        // (src/packs/rop3/render/menu.js:281).
        'i/MGR_GUI': mgrGui,
        'i/MGR_CM': mgrCm, // MissionData_drawBase child 0x10 (_cCMImage)
        'i/MGR_GM': mgrGm,
        // GameFrame_drawUIBack(0,7,3) non-hero actor icon: _cQMImage child 2
        // (i/MGR_QUICK @0x5076c-0x50780, GOT+0x210), a different bank from
        // the HUD strip's i/MGR_GUI.
        'i/MGR_QUICK': mgrQuick,
        // GameFrame_loadTitleImg @0x4fbe0: s/SPR_TITLESPR + i/MGR_TITLESPR
        // (the 9-child/16-action room banner) and i/IMG_TITLEBACK @0x4fc18
        // (the 164x126 card states 9..16 slide in).
        'i/MGR_TITLESPR': mgrTitleSpr,
        'i/IMG_TITLEBACK': [titleBack],
        // Chapter countdown strip: every staged i/MGR_TIMER gbm child in
        // manifest order (plate 50x21 + digit/colon strip 99x14) — the seam
        // painter indexes this array by the plan's child.
        'i/MGR_TIMER': mgrTimer,
      };
      // GameOver sprite actions (s/SPR_GOV cells 8/33/33): the parsed record
      // the fail-closed paint reads as sprites.GOV. Validated exact-EOF
      // before it enters the bundle — a short record throws here, never a
      // silently stalled state-1 machine.
      const sprites = { GOV: loadRoP3GameOverSprite(), TITLESPR: loadRoP3SpriteRecord('s/SPR_TITLESPR') };
      // [P3-C36] EventMgr_loadGameOver @0x43914: SP_loadSpResS(&_cSprGameOver,
      // "s/SPR_GOV" @0x9fe10, "i/MGR_GOV" @0x9fe20) @0x4395c — every staged
      // child in manifest (child) order: 63x142, 2x10, 119x25. The blit reads
      // this as spriteImages.GOV (paintRoP3GameOverPlan sprite arm).
      const spriteImages = {
        GOV: mgrGov,
        TITLESPR: Array.isArray(banks['i/MGR_TITLESPR']) ? banks['i/MGR_TITLESPR'] : [],
      };
      const font = rop3.fontRenderable && rop3.pack3.glyphFont
        ? { font: rop3.pack3.glyphFont, layout: layoutRoP3HfText, drawPage: drawRoP3Page }
        : null;
      return { banks, spriteCells: {}, sprites, spriteImages, font };
    }
    /** Parsed s/SPR_GOV record for the gameover bundle slot (fail closed). */
    function loadRoP3GameOverSprite() {
      const raw = (rop3.pack3.spritesJson?.sprites ?? []).find((item) => item.name === 's/SPR_GOV' && item.payloadHex);
      if (!raw) throw new Error('rop3 host art: missing sprite payload s/SPR_GOV');
      const record = parseSpriteRecord3(
        Uint8Array.from(String(raw.payloadHex).match(/../g) ?? [], (h) => Number.parseInt(h, 16)),
        raw.name,
      );
      validateRoP3GameOverSprite(record);
      return record;
    }
    function ensureRoP3HostArt() {
      if (rop3HostArt) return Promise.resolve(rop3HostArt);
      if (!rop3HostArtPromise) {
        rop3HostArtPromise = buildRoP3HostArt()
          .then((art) => { rop3HostArt = art; return art; })
          .catch((error) => { rop3HostArtPromise = null; throw error; });
      }
      return rop3HostArtPromise;
    }

    let rop3GameStarted = false;
    let rop3LoadingRes = false;
    let rop3LoadAccruedMs = 0;
    let rop3PendingLoadWhat5 = false;
    const rop3TitleRead = { hasKg: false, floor: 0, timeText: '00:00:00' }; // _isExistKGData/_iMnMapFloor/_chTime
    let rop3TitleObserved = null; // [P3-C49] the last titleOnPhase phase (start-cancel -> menu is MainMenu_OnMsgOpen(0))
    let rop3PendingMainMenuAudio = false;
    // [P3-C31] _iMnMapFloor @0xbf240 / _iMnMapMotIdx @0xbf2cc (.bss 0): the minimap
    // leaf's floor/motion, rewritten ONLY by MiniMap_OnMsgOpen's shown arm
    // (@0x86ebc/@0x86ecc); the popup arm (map off, or SCR[5] = 255) keeps them stale.
    const rop3MnMap = { floor: 0, mot: 0 };
    let rop3StartInFlight = false;
    // [P3-S21-10] A run start's lw3 load/Render is staged here by the title
    // input callback and executed by the next serialized host frame.
    let rop3PendingOpening = null;
    let rop3Host = null;
    const rop3Fx = { seen: 0, lastMap: undefined };

    // ---- native dg_u run-record projection --------------------------------
    // [rop3-host-r4]
    // The saves codec (src/packs/rop3/core/saves.js) speaks the NATIVE 1099-byte
    // "dg_u" field names; the port VM tracks a subset under its own names
    // (tickTimeS, swCharBytes, timer2, ...). The seam below is the ONE place
    // that projects VM -> record on save and record -> VM on load. Banks are
    // read live — the same cells exportRoP3Checkpoint reads. Absent cells fall
    // back to native init via slice().
    function projectRoP3RunRecord() {
      const session = rop3.session;
      const g = session.game;
      const chapter = g.timer2 ?? { limitMs: 0, paused: true };
      const r = g.rTimer ?? { limitMs: 0 };
      const u8 = (v, d = 0) => (Number.isInteger(v) && v >= 0 && v <= 255 ? v : d);
      const slice = (v, n, fill = 0) => {
        if (!Array.isArray(v)) return new Array(n).fill(fill);
        const out = v.slice(0, n);
        while (out.length < n) out.push(fill);
        return out;
      };
      // [rop3-parity-lifecycle] GameFrame_getTimerLimit @0x50040 /
      // getRTimerLimit @0x4fdb0 = limit - accumulated elapsed (the REMAINING
      // time; every save path paused the clocks first, folding elapsed).
      // +0x58 and +0x49 are both written by RTimerOn @0x4fe74/@0x4febc and
      // cleared by RTimerOff/RTimerInit; +0x29 is TimerOn's style byte
      // (@0x501d8) and RTimerOn's 1 (@0x4fe90).
      // getTimerLimit @0x50040 / getRTimerLimit @0x4fdb0 = limit - BANK: drop
      // the stored draw gap the port holds inside elapsedMs between polls (a
      // banked pause already zeroed it, so this only bites on an unpaused read).
      const bankOf = (t) => (Number.isFinite(t.elapsedMs) ? t.elapsedMs : 0)
        - (Number.isFinite(t._pollGapMs) ? t._pollGapMs : 0);
      const remaining = (t) => (Number.isFinite(t.limitMs) && t.limitMs !== 0
        ? Math.trunc(t.limitMs - bankOf(t)) : 0);
      const rOn = g.rTimerOn === true && r.limitMs > 0 ? 1 : 0;
      const m0 = g.mode0FrameFlags;
      return {
        timerVisible: g.timerFlag29 ? 1 : 0, // the sticky GameFrame+0x29 byte (VM-tracked)
        rTimerVisible: m0 ? m0.r58 : rOn,
        chapterTimerOn: m0 ? m0.r49 : rOn,
        timerLimitMs: remaining(chapter),
        rTimerLimitMs: remaining(r),
        analogKey0: slice(g.analogKey0, 4),
        isMiniMapOn: u8(g.isMiniMapOn),
        mapId: u8(session.mapId),
        miniMapIdx: u8(g.miniMapIdx), // [P3-C31] saveDGameData @0x4e464 ldrb -> @0x4e4b8 dg_u+0x19: the RAW byte (255 stays 255)
        heroChar: u8(g.heroChar),
        tickTime: Number.isInteger(g.tickTimeS) ? g.tickTimeS : -1,
        tickEvtNum: Number.isInteger(g.tickEvtNum) ? g.tickEvtNum : -1,
        timeCharCurIdx: u8(g.timeCharCurIdx),
        timeTimeCurIdx: u8(g.timeTimeCurIdx),
        goalIdx: Number.isInteger(g.goalIdx) ? g.goalIdx : -1,
        charHp: slice(g.charHp, 5),
        switchCharBytes: slice(g.swCharBytes, 4),
        passCharBytes: slice(g.passCharBytes, 4),
        swEventBytes: slice(g.swEventBytes, 94),
        swSituBytes: slice(g.swSituBytes, 8),
        eachMapSituBytes: slice(g.eachMapSituBytes, 7),
        norObjBytes: slice(g.norObjBytes, 276),
        doorBytes: slice(g.doorBytes, 69),
        doorExistBytes: slice(g.doorExistBytes, 69),
        topObjBytes: slice(g.topObjBytes, 69),
        topObjMotBytes: slice(g.topObjMotBytes, 138),
        parObjBytes: slice(g.parObjBytes, 35),
        zoneObjBytes: slice(g.zoneObjBytes, 152),
        timelineBytes: slice(g.timelineBytes, 132, 0xff),
        timelineCharBytes: slice(g.timelineCharBytes, 4),
      };
    }
    function importRoP3RunRecord(decoded, { full, mode0 = false } = {}) {
      const g = rop3.session.game;
      // kg_h persistent meta lands in BOTH modes (native loadKGameData
      // @0x4dcb8 runs on continue AND on restart-keep-meta): onto the keys
      // gameplay actually reads (game.sw* banks, profile.endings), never the
      // codec-named dead keys applyLoad writes. Unsourced counters/banks are
      // skipped fail-closed inside applyProfileSave.
      if (decoded?.profile) {
        applyProfileSave(g, rop3.session.profile, decoded.profile, { full });
      }
      const rec = decoded?.run;
      if (!full) {
        g.mode0FrameFlags = null;
        // [rop3-parity-lifecycle] mode 2 (@0x4e950): dg_u is NEVER read —
        // initDGameData already ran (resetRoP3Run); only the it_e bag lands,
        // filtered to the coll rewards (Item_removeAllExceptCollItem @0x69680).
        const raw = decoded?.item?.itemSlots;
        if (Array.isArray(raw)) g.itemSlots = raw.filter((t) => isCollItemRop3(t)); // initItemData @0x4d5a4 -> @0x69680 (166..169)
        return;
      }
      if (!rec) return;
      if (full) {
        // [rop3-host-r4]
        if (Array.isArray(rec.swEventBytes)) g.swEventBytes = [...rec.swEventBytes];
        if (Array.isArray(rec.swSituBytes)) g.swSituBytes = [...rec.swSituBytes];
        if (Array.isArray(rec.switchCharBytes)) g.swCharBytes = [...rec.switchCharBytes];
        if (Array.isArray(rec.passCharBytes)) g.passCharBytes = [...rec.passCharBytes];
        if (Array.isArray(rec.charHp)) g.charHp = [...rec.charHp];
        if (Array.isArray(rec.analogKey0)) g.analogKey0 = [...rec.analogKey0];
        if (Array.isArray(rec.eachMapSituBytes)) g.eachMapSituBytes = [...rec.eachMapSituBytes];
        if (Array.isArray(rec.norObjBytes)) g.norObjBytes = [...rec.norObjBytes];
        if (Array.isArray(rec.doorBytes)) g.doorBytes = [...rec.doorBytes];
        if (Array.isArray(rec.doorExistBytes)) g.doorExistBytes = [...rec.doorExistBytes];
        if (Array.isArray(rec.topObjBytes)) g.topObjBytes = [...rec.topObjBytes];
        if (Array.isArray(rec.topObjMotBytes)) g.topObjMotBytes = [...rec.topObjMotBytes];
        if (Array.isArray(rec.parObjBytes)) g.parObjBytes = [...rec.parObjBytes];
        if (Array.isArray(rec.zoneObjBytes)) g.zoneObjBytes = [...rec.zoneObjBytes];
        if (Array.isArray(rec.timelineBytes)) g.timelineBytes = [...rec.timelineBytes];
        if (Array.isArray(rec.timelineCharBytes)) g.timelineCharBytes = [...rec.timelineCharBytes];
      }
      if (Number.isInteger(rec.heroChar)) g.heroChar = rec.heroChar;
      if (Number.isInteger(rec.timeCharCurIdx)) g.timeCharCurIdx = rec.timeCharCurIdx;
      if (Number.isInteger(rec.timeTimeCurIdx)) g.timeTimeCurIdx = rec.timeTimeCurIdx;
      if (Number.isInteger(rec.goalIdx)) g.goalIdx = rec.goalIdx;
      if (Number.isInteger(rec.tickTime)) g.tickTimeS = rec.tickTime;
      if (Number.isInteger(rec.tickEvtNum)) g.tickEvtNum = rec.tickEvtNum;
      if (Number.isInteger(rec.miniMapIdx)) g.miniMapIdx = rec.miniMapIdx & 0xff; // [P3-C31] loadDGameData @0x4df80/@0x4dfac; the map load then re-stamps SCR[5]
      if (Number.isInteger(rec.isMiniMapOn)) g.isMiniMapOn = rec.isMiniMapOn;
      // StartMenu_initVal @0x8ef58 calls GameData_loadDGameData(0) @0x4dea0:
      // restores +0x29/+0x58/+0x49 (@0x4df00/@0x4df18/@0x4df34), skips
      // loadTimer/loadRTimer when r0 == 0 (@0x4df30 cmp r6,#0), writes dg_u[0x18]
      // to _mapToLoad (not _curMapNum, so session.mapId stays untouched), and
      // does not call GameData_loadItemData.
      if (mode0) {
        g.timerFlag29 = rec.timerVisible === 1 ? 1 : 0;
        g.rTimerOn = rec.rTimerVisible === 1;
        g.mode0FrameFlags = {
          r58: rec.rTimerVisible === 1 ? 1 : 0,
          r49: rec.chapterTimerOn === 1 ? 1 : 0,
        };
        return;
      }
      g.mode0FrameFlags = null;
      // [rop3-parity-lifecycle] loadDGameData(1) @0x4df00/@0x4df18/@0x4df34
      // restores frame +0x29/+0x58/+0x49, then GameFrame_loadTimer @0x5024c
      // (limit > 0 -> TimerOn(limit, +0x29) + TimerPause(1): armed PAUSED
      // with a FRESH elapsed — the stored limit is the REMAINING time) and
      // GameFrame_loadRTimer @0x4ff0c (limit > 0 AND +0x49 -> RTimerOn +
      // pause, else RTimerInit). The 'chapterTimerOn' lane IS +0x49.
      const arm = (t, limitMs, style) => {
        if (!t) return;
        // loadTimer/loadRTimer arm a FRESH elapsed: the fresh bank holds no
        // drawTimer sample gap yet (mirrors _roP3TimerOn / checkpoint import).
        t.elapsedMs = 0; t._pollGapMs = 0; t.paused = true;
        if (Number.isSafeInteger(limitMs) && limitMs > 0) { t.limitMs = limitMs; t.loaded = true; t.style = style; }
        else { t.limitMs = 0; t.loaded = false; }
      };
      g.timerFlag29 = rec.timerVisible === 1 ? 1 : 0; // loadDGameData @0x4df00 (== 1 test)
      arm(g.timer2, rec.timerLimitMs, g.timerFlag29);
      arm(g.rTimer, rec.chapterTimerOn === 1 ? rec.rTimerLimitMs : 0, 0);
      if (g.rTimer?.loaded === true) g.timerFlag29 = 1; // loadRTimer -> RTimerOn @0x4fe90
      g.rTimerOn = rec.rTimerVisible === 1;
      const raw = decoded?.item?.itemSlots;
      // continue (mode 1 @0x4e97c): loadItemData -> Item_setSaveData @0x6a10c restores
      // the record wholesale; decodeItemSave yields the u8 types the VM bag holds.
      if (Array.isArray(raw)) g.itemSlots = [...raw];
    }

    // ================= RO P3 SHELL (GameMenu + leaves + collection) ==============
    // Host-side owner for the committed shell machines. render/rop3/{menu,
    // secondary,collection}.js stay pure (machines + act outcomes); catalogs3
    // supplies the real leaf strings; the decoded td/ banks supply every hit
    // rect. This host owns open/close state, input routing and dataset
    // publication. No canvas painting here (the menu sprite art is not in the
    // host bundle) — every proof asserts published acts, tabs, switch bits
    // and catalog strings, never a drawn box.
    const rop3Shell = { menu: null, leaf: null, collection: null, titleLeaf: null, front: null };
    const rop3GameMenu = { cur: 0, count: 0 }; // single persistent native _gameMenu MenuFrame @0xbcbe4
    let rop3CollResLoaded = false;
    // CSV_getByte @0x6a6e0 is `ldrsb r0, [r0, r3]`. A null _pItemData[6] faults
    // the guest. Later keys, pointers and frames do not run until reload.
    let rop3NativeFaulted = false;
    function rop3HaltNativeFault(error) {
      rop3NativeFaulted = true;
      const msg = String(error?.message ?? error);
      canvas.dataset.rop3HostError = msg;
      canvas.dataset.rop3SoftkeyError = msg;
      canvas.dataset.rop3State = 'faulted';
      canvas.dataset.rop3VmState = 'faulted';
    }
    /** Tab index -> in-game leaf (ROP3_GM_TABS order: Char/Keyword/TimeLine/Opt/Sys). */
    const ROP3_TAB_LEAF = Object.freeze(['char', 'keyword', 'timeline', 'opt', 'sys']);
    /** In-game leaf -> native OnMsgOpen name (PAPER_OPEN_MOTIONS key). */
    const ROP3_LEAF_NATIVE = Object.freeze({
      char: 'CharMenu', keyword: 'KeywordMenu', timeline: 'TimeLine',
      opt: 'OptMainMenu', sys: 'SysMenu', mission: 'MissionMenu', minimap: 'MiniMap',
      item: 'QuickMenu', // '3' key 0x33 -> QuickMenu_OnMsgOpen(1,1) (spec shell-surfaces §HUD); paper motion unlocated => hidden
    });
    // GameMenu_closePaperMot @0x521f8: the settled in-menu papers close on the
    // one-step-back motion (6->5, 7->4, 8->3, 13->12, 14->11, 16/17->16);
    // any other motion returns without a store (@0x5227c).
    const ROP3_MENU_CLOSE_PAPER = Object.freeze({ 6: 5, 7: 4, 8: 3, 13: 12, 14: 11, 16: 16, 17: 16 });

    function rop3ShellText(bank, id) {
      const v = rop3Content?.textBanks?.[bank]?.entries?.[id];
      return typeof v === 'string' && v.length > 0 ? v : null;
    }
    function rop3ShellCatalog(fn, id) {
      try {
        if (!rop3Catalogs) return null;
        const v = fn(rop3Catalogs, id);
        return typeof v === 'string' && v.length > 0 ? v : null;
      } catch { return null; }
    }
    function rop3SafeSwitch(read) {
      try { const v = read(); return Number.isInteger(v) ? v : null; } catch { return null; }
    }
    /** Bank act under a logical point (the title adapter's page-4 scan shape). */
    function rop3BankAct(bankName, pageIdx, lx, ly) {
      const page = rop3TouchLayouts?.[bankName]?.pages?.[pageIdx] ?? null;
      if (!page || !Array.isArray(page.zones)) return -1;
      const ox = page.originX ?? 0;
      const oy = page.originY ?? 0;
      const z = page.zones.find((zn) => lx - ox >= zn.x1 && lx - ox < zn.x2 && ly - oy >= zn.y1 && ly - oy < zn.y2);
      return z ? z.act : -1;
    }
    /** First bank hit over several candidate pages (leaf page variants).
     *  `bank` is the td/ record the ACTIVE stu element loaded: in-game leaves
     *  live on td/T_D_GM, while a System sheet opened from the title keeps the
     *  MainMenu_loadRes @0x71280-@0x71298 td/T_D_MM bank (S15-05). */
    function rop3LeafBankAct(kind, lx, ly, bank = ((typeof rop3GameStarted !== 'boolean' || !rop3GameStarted) ? 'td/T_D_MM' : 'td/T_D_GM')) {
      const pages = kind === 'char' ? [3, 4, 5] : kind === 'keyword' ? [8, 9]
        : kind === 'timeline' ? [0xc, 0xd] : kind === 'opt' ? [0xe, 0xf]
          : kind === 'sys' ? [0x14, 0x15] : [];
      // ORIGINAL-BUG P3-S07-R2-13: Title-side TimeLine, System and Quit retain td/T_D_MM loaded by MainMenu_loadRes; out-of-game openers do not rebind the bank to td/T_D_GM
      const effectiveBank = (bank === 'td/T_D_MM' && (kind === 'timeline' || kind === 'sys')
        && typeof rop3PatchEnabled === 'function' && rop3PatchEnabled('ROP3-B08', 'rop3LeafBankAct', { kind }))
        ? 'td/T_D_GM' : bank;
      for (const p of pages) {
        const act = rop3BankAct(effectiveBank, p, lx, ly);
        if (act !== -1) return { act, page: p };
      }
      return { act: -1, page: -1 };
    }
    function rop3CountMissionSwitches() {
      const g = rop3.session.game;
      let n = 0;
      for (let id = 0; id < ROP3_MISSION.total; id += 1) {
        if (rop3SafeSwitch(() => getSwitchMissionRop3(g, id)) === 1) n += 1;
      }
      return n;
    }
    function rop3TimelineCursorDsc() {
      const bank = rop3.session.game.timeline;
      const first = Array.isArray(bank) ? bank.find((v) => Number.isInteger(v) && v >= 0) : null;
      return first ?? 0;
    }
    /** KeywordMenu_init @0x6c564 list build: tab ids ascending out-of-game
     *  (getCountAllKeywordType @0x4f4ec); in-game the three accumulating
     *  state-tier passes 1,2,3 ids ascending (getCountEnableKeywordType
     *  @0x4f634). Category reads getKeywordCategory (d/DI_06 col2), switches
     *  read the live 2-bit bank. Missing catalogs => [] (empty Text(1,0x17)). */
    function rop3KeywordTabIds(category) {
      if (!rop3Catalogs) return [];
      const out = [];
      for (let id = 0; id < 210; id += 1) {
        try {
          if (getKeywordCategory(rop3Catalogs, id) === category) out.push(id);
        } catch { break; }
      }
      return out;
    }
    function rop3BuildKeywordIds(category, inGame) {
      const tabIds = rop3KeywordTabIds(category);
      if (!inGame) return tabIds;
      const g = rop3.session.game;
      const sw = (id) => rop3SafeSwitch(() => getSwitchKeywordRop3(g, id)) ?? 0;
      return [1, 2, 3].flatMap((tier) => tabIds.filter((id) => sw(id) === tier));
    }
    /** KeywordDscMenu confirm landing: no voice in the 320 B path; a state-2
     *  note marks READ (=3) on open (selectKeyword @0x6ae68). Returns the id. */
    function rop3OpenKeywordDetail(leaf, idx) {
      const g = rop3.session.game;
      const id = leaf.ids[idx];
      const sw = rop3SafeSwitch(() => getSwitchKeywordRop3(g, id));
      if (sw === 2) {
        try { setSwitchKeywordRop3(g, id, 3); } catch { /* read-mark best-effort */ }
      }
      leaf.detail = { id, idx };
      const d = canvas.dataset;
      d.rop3LeafTitle = rop3ShellCatalog(getKeywordSubect, id) ?? d.rop3LeafTitle;
      d.rop3LeafExtra = `detail:${id}:read:${sw === 2 ? 3 : sw}`;
      d.rop3MenuKey = `leaf:keyword:detail:${id}`;
      return id;
    }
    /** Step a paper machine to its settle target and return the trail. The
     *  per-cell maxFrame needs the SPR_GM_P record (not in the host bundle),
     *  so cells advance one per step; the SETTLE CHAIN is the real
     *  PAPER_CHAIN table under test (e.g. 0xf->0x11, 0->6). */
    function rop3SettlePaper(paper, mot) {
      paper.changePaperState(mot);
      const trail = [mot];
      for (let i = 0; i < 4 && paper.isMoving(); i += 1) {
        const r = paper.drawPaper(1, () => 0);
        for (const e of r.events) trail.push(e);
        if (r.hidden) break;
      }
      return trail;
    }

    /** [U-GM] EventMgr_isSelectPopup @0x41a30 ([em+0x18] == 4 and [em+0x1a] == -1 or > 0): the
     *  parked select a GameMenu was opened over (EventMgr_KeyPressed -16 -> selectBack). The
     *  port's twin of the popup is the select wait (syncRoP3SelectMount, the HUD band gate). */
    function rop3SelectPopupLive() {
      try { return rop3.session?.wait === 'select'; } catch { return false; }
    }
    /** GameMenu_OnMsgOpen @0x59188-@0x5919c / MissionMenu_OnMsgOpen
     *  @0x87a94-@0x87acc / TimeLine_OnMsgOpen @0x54fb8/@0x54ff0-@0x54ff8:
     *  every owner-entry pause picks up the running chapter/R/playtime clocks
     *  at the ACTUAL call instant (TimerPause(1)/RTimerPause(1)/
     *  PlaytimePause(1) each sample MC_knlCurrentTime inside the pause). The
     *  shared seam banks the pump's pending slice plus the input-to-boundary
     *  tail once, then freezes the clocks. */
    function rop3PauseOwnerClocks() {
      if (typeof rop3GameStarted === 'boolean' && !rop3GameStarted) return null;
      try { return rop3Session.pauseRoP3Timers(true); } catch { return null; }
    }
    /** GameMenu_OnMsgOpen @0x59108 host tail: the ONLY changeGmUiState(1) call
     *  site, paper starts hidden, then the 6-frame open animation to state 3. */
    function rop3OpenGameMenu() {
      const d = canvas.dataset;
      // [rop3-parity-select] EventMgr_KeyPressed @0x49818: the -16 arm over a
      // live select (+0x1c == 0) runs STimerPause(1) before GameMenu_OnMsgOpen.
      // S10-02 / S18-04: bank the running STimer to the actual menu-open
      // timestamp before pausing, including an outstanding first-key start.
      try {
        if (rop3.session.wait === 'select') {
          const wallNow = typeof rop3WallNow === 'function' ? rop3WallNow() : Date.now();
          rop3.session.pauseSelectTimer?.(wallNow);
        }
      } catch { /* no select */ }
      try {
        const strip = tabStripHitMap(rop3TouchLayouts?.['td/T_D_GM'] ?? null);
        if (strip.length !== 5 || ROP3_GM_TABS.length !== 5) {
          throw new Error(`rop3 menu: T_D_GM page 0 is not the 5-tab strip (${strip.length} zones)`);
        }
        rop3GameMenu.cur = 0; rop3GameMenu.count = 5; // MenuFrame_setMenu(&_gameMenu, 5, 1, 0, 0) @0x5914c
        const box = {
          get tab() { return rop3GameMenu.cur; },
          set tab(v) { rop3GameMenu.cur = v; },
        };
        // 메뉴 속도 (_iOptionSel[8], the Speed page row 2) routes both machines' fast path.
        const ui = createGmUiMachine({ tab: () => box.tab, skipAnim: () => rop3OptionCells()[8] === 1, selectPopup: rop3SelectPopupLive }); // GameMenu_changeGmUiSprMot @0x55388: the select-popup strip art (+0x11 / +0x0f)
        const paper = createPaperMachine({ skipAnim: () => rop3OptionCells()[8] === 1 });
        ui.changeGmUiState(1);
        paper.changePaperState(-1);
        // The 6-frame open animation runs one native frame per 50 ms slice
        // (rop3GameMenuSlice); the frame backdrop is Map_drawMap(0) blurred
        // by DM_BoxBlurLCD(2) (@0x59160/@0x59174), captured once here.
        // The capture is a REAL draw at this input instant: ParticleOnIdle
        // @0x85f40 samples MC_knlCurrentTime, so its clock step is the actual
        // unconsumed wall time since the last draw (0 when the pump just
        // consumed it) — never a frame-period substitute.
        rop3Shell.menu = {
          get tab() { return rop3GameMenu.cur; },
          set tab(v) { rop3GameMenu.cur = v; rop3GameMenu.count = 5; },
          box, ui, paper, snapshot: null, uiFrom: 1, firstPaint: true,
        };
        const menuRef = rop3Shell.menu;
        const menuPend = typeof rop3RoomWallPendingMs === 'number' && Number.isFinite(rop3RoomWallPendingMs) ? Math.floor(rop3RoomWallPendingMs) : 0;
        // GameMenu_OnMsgOpen @0x59160/0x59174 runs the capture draw + blur
        // INSIDE the key event, and only then TimerPause @0x5918c, RTimerPause
        // @0x59194 and PlaytimePause @0x5919c each sample the clock. The
        // port's capture is asynchronous, so the single-threaded native order
        // is kept by holding the frame latch (the same one timerCB's whole
        // frame uses) until the capture finished and the pauses ran: no pump
        // slice may consume the interval in between.
        const openLatch = rop3.session;
        const ownsLatch = openLatch._hostFrameInFlight !== true;
        if (ownsLatch) openLatch._hostFrameInFlight = true;
        // The latch is only owned by this call when no timerCB frame was
        // already running; this flag keeps a frame that finishes in between
        // from admitting its successor until the capture and the three
        // native pauses have run.
        openLatch._hostMenuOpenPending = true;
        const finishOpen = () => {
          try { if (typeof rop3PauseOwnerClocks === 'function') rop3PauseOwnerClocks(); }
          finally {
            openLatch._hostMenuOpenPending = false;
            if (ownsLatch) openLatch._hostFrameInFlight = false;
          }
        };
        let capture;
        try {
          capture = rop3.captureGameMenuSnapshot({ elapsedMs: menuPend });
        } catch (error) {
          openLatch._hostMenuOpenPending = false;
          if (ownsLatch) openLatch._hostFrameInFlight = false;
          throw error;
        }
        Promise.resolve(capture)
          .then((snap) => {
            menuRef.snapshot = snap;
            if (rop3Shell.menu === menuRef && menuRef.firstPaint && typeof rop3GameMenuSlice === 'function') {
              rop3GameMenuSlice();
            }
          })
          .catch((error) => { d.rop3MenuError = String(error?.message ?? error); })
          .finally(finishOpen);
        // GameMenu_OnMsgOpen @0x59188-@0x5919c: after the capture draw,
        // TimerPause(1)/RTimerPause(1)/PlaytimePause(1) bank through the
        // actual owner-entry instant and freeze the clocks (finishOpen).
        d.rop3Menu = 'open';
        d.rop3MenuTab = '0';
        d.rop3MenuUi = `1->${ui.gmUiState}:anim`;
        d.rop3MenuPaper = '-1:hidden';
        return 'open';
      } catch (error) {
        d.rop3MenuError = String(error?.message ?? error);
        return 'open-failed';
      }
    }
    // [rop3-host-r4]
    /** GameMenu_KeyPressed -16 @0x565a8: changeGmUiState(2) — the 5-frame
     *  close (wash 40-5*frm, strip close motion) runs in rop3GameMenuSlice and
     *  its 'closed' event (changeGmUiFrm @0x56894 -> GameMenu_Close) finishes
     *  the close. Without a painted frame (no snapshot yet) it closes at once. */
    function rop3FadeCloseGameMenu(via) {
      const menu = rop3Shell.menu;
      if (!menu) return 'none';
      // GameMenu_KeyPressed -16 @0x56508: state 2 refuses the close.
      if (menu.ui.gmUiState === 2) return 'refuse:state2';
      if (menu.closing) return 'closing';
      if (!menu.snapshot && !menu.outOfGame) return rop3CloseGameMenu(via);
      menu.closing = via;
      menu.uiFrom = 2;
      menu.ui.changeGmUiState(2);
      canvas.dataset.rop3Menu = 'closing';
      canvas.dataset.rop3MenuUi = '2->2:anim';
      canvas.dataset.rop3MenuKey = via;
      return 'closing';
    }
    function rop3CloseGameMenu(via = 'close') {
      if (typeof rop3Host !== 'undefined' && rop3Host.saves?.quickSavePopup) rop3Host.saves.quickSavePopup.deferred = true;
      // [P3-S10-08] GameMenu_Close @0x56724 splits on EventMgr_isSelectPopup
      // @0x41a30 ([em+0x18] == 4 and the select timer byte [em+0x1a] == -1 or
      // > 0): a parked select takes @0x56748 -> EventMgr_OnMsgEvent @0x41f54,
      // NEVER GameFrame_SetElementFunc, and that path's @0x41fd8-@0x41fe0
      // resets the check sprite: MenuFrame_changeCMCursorEff(0, 9) @0x77258
      // (motion 9, cell 0). The select surface keeps its motion-8 cell from
      // an UP/DOWN otherwise (boot drawSelectCMEff only resets on a new id).
      // S12-08 / S18-V01: GameMenu_Close @0x56724-@0x56748 splits on
      // EventMgr_isSelectPopup @0x41a30: a live select popup branches directly
      // to EventMgr_OnMsgEvent @0x41f54 without calling
      // GameFrame_SetElementFunc @0x503a8, preserving the 20 fps / 50 ms
      // cadence and skipping situ/item-event rearm.
      if (rop3SelectPopupLive()) {
        rop3.selectCmEff?.(9);
      } else {
        rop3GameFrameSetElement(); // GameMenu_Close -> GameFrame_SetElementFunc @0x503a8
      }
      const wasOpt = rop3Shell.leaf?.kind === 'opt' && rop3Shell.leaf.st?.page === 'snd';
      const hadMenu = !!rop3Shell.menu;
      rop3Shell.menu = null;
      if (hadMenu && (typeof rop3GameStarted === 'undefined' || rop3GameStarted)) void rop3RenderRoomWithBand({ advance: false }).catch((error) => { canvas.dataset.rop3HostError = String(error?.message ?? error); });
      rop3Shell.leaf = null;
      if (wasOpt) { try { rop3Host.audio.handle({ type: 'menu', menu: 'options', phase: 'close' }); } catch { /* reducer */ } }
      // A completed manual-save notice belongs to the SysMenu element; once
      // the GameMenu closes there is no native owner left to draw or key it.
      // (A still-pending write keeps its popup so reopening SysMenu resumes.)
      try {
        const st = rop3Host.saves.status?.();
        if (st && st.quickSaveState === 0 && st.saveStep === 1) rop3Host.saves.dismiss?.();
      } catch { /* saves best-effort */ }
      const d = canvas.dataset;
      d.rop3Menu = 'closed';
      d.rop3Leaf = 'closed';
      d.rop3MenuKey = via;
      return 'closed';
    }
    /** DetailMenu_Close @0x59224 for the in-game System main sheet. Settled
     *  motions 6/0xd/0x11 run GameMenu_OnMsgOpen(tab, 0) and changeGmUiState(3)
     *  (0x59258..0x59270); every arm then GameMenu_closePaperMot @0x521f8
     *  (0xd -> 0xc, 0xe -> 0xb, 6 -> 5, 7 -> 4, 8 -> 3). */
    function rop3CloseSysSheet(via) {
      return rop3CloseLeaf(via);
    }
    function rop3CloseLeaf(via = 'close') {
      if (typeof rop3Host !== 'undefined' && rop3Host.saves?.quickSavePopup) rop3Host.saves.quickSavePopup.deferred = true;
      const wasOpt = rop3Shell.leaf?.kind === 'opt' && rop3Shell.leaf.st?.page === 'snd';
      const menu = rop3Shell.menu;
      if (menu) {
        // DetailMenu_Close @0x59224: a settled in-menu sheet (paper 6/13/17)
        // re-runs GameMenu_OnMsgOpen(curTab,0) @0x59258-68, sets UI3
        // @0x5926c-70, then closes the paper through GameMenu_closePaperMot.
        // The native machine has no persistent "closing" flag; a selection
        // that interrupted UI2 must not keep the menu stuck closed.
        menu.closing = null;
        const pm = menu.paper?.paperMot;
        if (pm === 6 || pm === 13 || pm === 17) {
          menu.ui.changeGmUiState(3);
          menu.uiFrom = 3;
          canvas.dataset.rop3MenuUi = `3->${menu.ui.gmUiState}:leaf-close`;
        }
        const closeTable = typeof ROP3_MENU_CLOSE_PAPER !== 'undefined' ? ROP3_MENU_CLOSE_PAPER : ROP3_CLOSE_PAPER;
        const closeMot = closeTable[pm];
        if (closeMot !== undefined) {
          menu.paper.changePaperState(closeMot);
          canvas.dataset.rop3MenuPaper = `${closeMot}:closing`;
        }
      }
      // MissionMenu / MiniMap close through GameFrame_SetElementFunc @0x503a8,
      // whose Cursor_setShow(1) @0x503c4 shows the world cursor again.
      const toRoom = !!(rop3Shell.leaf?.nb && !rop3Shell.menu && rop3GameStarted);
      if (toRoom) {
        try { ROP3W.cursorSetShow(rop3.session.world3, 1); } catch { /* no world */ }
        // [P3-C23] MiniMap_KeyPressed @0x86d20-@0x86d28 / MissionMenu_KeyPressed
        // @0x87154 tail into SetElementFunc (situation re-arm @0x50488; the frame
        // rate and item-event halves are no-ops here).
        rop3GameFrameSetElement();
      }
      // [P3-C43] every QuickMenu exit ends in GameFrame_SetElementFunc @0x503a8 -> Cursor_setShow(1)
      // @0x503c0-@0x503c4 (QuickMenu_Close @0x87ee4, PassKey @0x8938c, InvenKey @0x899dc,
      // KeyPressed @0x89b60, Item_setUseItemMode @0x69cd0): the bag never leaves the cursor hidden.
      if (rop3Shell.leaf?.kind === 'item') {
        rop3Shell.leaf.touchCoords = null;
        rop3Shell.leaf.touchAct = -1;
        try { ROP3W.cursorSetShow(rop3.session.world3, 1); } catch { /* no world */ }
      }
      if (typeof rop3QuickMenuPendingTap !== 'undefined') rop3QuickMenuPendingTap = null;
      if (typeof rop3NotebookPendingTap !== 'undefined') rop3NotebookPendingTap = null;
      rop3Shell.leaf = null;
      if (typeof rop3ShellPendingTap !== 'undefined') rop3ShellPendingTap = null;
      if (wasOpt) { try { rop3Host.audio.handle({ type: 'menu', menu: 'options', phase: 'close' }); } catch { /* reducer */ } }
      canvas.dataset.rop3Leaf = 'closed';
      canvas.dataset.rop3MenuKey = via;
      // [P3-C23] the close runs in the leaf's Process phase; MainFrame_Render
      // @0x6e654 then renders the NEW element (GameFrame_Render) the same frame.
      if (toRoom) void rop3RenderRoomWithBand({ advance: false }).catch((error) => { canvas.dataset.rop3HostError = String(error?.message ?? error); });
      return 'closed-leaf';
    }
    /** Open one in-game leaf with its real content (catalog strings + live VM
     *  switch bits + the paper open/settle motion for its native surface). */
    function rop3OpenLeaf(kind, { fromMenu = false } = {}) {
      const d = canvas.dataset;
      const g = rop3.session.game;
      // QuickMenu_OnMsgOpen @0x89de0..0x89df4 returns before ANY mutation
      // when the live cursor is hidden or type 2, including the open counter.
      if (kind === 'item') {
        const cur = rop3.session.world3?.cur;
        if (!cur?.[ROP3W.CUR.SHOW] || cur[ROP3W.CUR.TYPE] === 2) return 'gated';
      }
      rop3Shell.leaf = { kind, cursor: 0, fromMenu, touchGen: 0 };
      if (typeof rop3ShellPendingTap !== 'undefined') rop3ShellPendingTap = null;
      let title = null;
      let extra = null;
      if (kind === 'mission') {
        try { rop3Session.pauseRoP3Timers(true); } catch { /* no session */ }
        rop3Shell.leaf.firstPaint = true;
        title = rop3ShellCatalog(getMissionTitle, 0);
        extra = `cursor:0:bit:${rop3SafeSwitch(() => getSwitchMissionRop3(g, 0))}:open:${rop3CountMissionSwitches()}/${ROP3_MISSION.total}`;
        // MissionMenu_OnMsgOpen(1) @0x87998 (in game): Init (setMenu(3,5,20) +
        // setPage(15)), _iOpenMission, CMEff (0,0xf)/(1,0x11), paper 0xf.
        rop3Shell.leaf.nb = nbMissionOpen({ getSwitch: (i) => rop3SafeSwitch(() => getSwitchMissionRop3(g, i)) ?? 0, inGame: true });
        rop3Shell.leaf.paper = createPaperMachine({ skipAnim: () => rop3OptionCells()[8] === 1 });
        rop3Shell.leaf.paper.changePaperState(rop3Shell.leaf.nb.paperOpen);
        try { ROP3W.cursorSetShow(rop3.session.world3, 0); } catch { /* no world */ } // Cursor_setShow(0) @0x87ac4
      } else if (kind === 'minimap') {
        try { rop3Session.pauseRoP3Timers(true); } catch { /* no session */ }
        rop3Shell.leaf.firstPaint = true;
        // [P3-C31] MiniMap_OnMsgOpen(1) @0x86e04 reads the SIGNED room index
        // (`ldrsb [_iMiniMapIdx]` @0x86e94), never the minigame slot.
        const idx = rop3MiniMapIdxS8(g);
        const goalIdx = Number.isInteger(g.goalIdx) ? g.goalIdx : -1;
        // Shown/popup, the stale-unless-shown floor/mot twin, MiniMap_loadRes
        // (resLoaded) and the _switchMiniMap visit stamp (idx <= 0x2a,
        // @0x86f4c..0x86f78: a first visit sets the bit; all of 0..42 but 35 ->
        // setMissionSwitch(15, 1)); paper 0xf on both arms (@0x86e1c).
        const open = nbMiniMapOpenNative({
          on: g.isMiniMapOn === 1, idx, mn: rop3MnMap,
          visit: Array.isArray(g.miniMapBytes) ? g.miniMapBytes : null,
        });
        if (open.award15) { try { setMissionSwitchRoP3(g, 15, 1); } catch { /* bank absent */ } }
        title = rop3ShellCatalog(getRoP3RoomTitleNative, idx); // drawMinimap @0x869c0: ItemData_getRoomTitle(s8 idx)
        let goal = null;
        try {
          const panel = rop3Catalogs ? getGoalPanel(rop3Catalogs, goalIdx) : null;
          goal = panel ? (panel.placeholder ? `dashes:${panel.dashes.length}` : String(panel.title)) : null;
        } catch { goal = null; }
        extra = `miniIdx:${idx}:floor:${open.floor}:mot:${open.mot}:goal:${goal ?? 'none'}`;
        rop3Shell.leaf.nb = { ...open, goal: goalIdx };
        rop3Shell.leaf.paper = createPaperMachine({ skipAnim: () => rop3OptionCells()[8] === 1 });
        rop3Shell.leaf.paper.changePaperState(open.paperOpen);
        try { ROP3W.cursorSetShow(rop3.session.world3, 0); } catch { /* no world */ } // Cursor_setShow(0) @0x86e78
      } else if (kind === 'char') {
        title = rop3ShellCatalog(getCharName, 0);
        // CharMenu_OnMsgOpen(1) @0x34064: init(1) over the live switch bank.
        const { ids } = nbCountEnableChar(1, { inGame: true, getSwitchChar: (i) => rop3SafeSwitch(() => getSwitchCharRop3(g, i)) ?? 0 });
        const char = nbCharOpen({ ids, inGame: true });
        // CharMenu_OnMsgOpen(1) @0x34148: stuSetPage(3) + attach 4/5 from the cursor.
        rop3Shell.leaf.nb = { view: 'char', char, charTouchPage: char.mm.cur >= char.mm.perPage ? 5 : 4 };
      } else if (kind === 'keyword') {
        // KeywordMenu_OnMsgOpen(1) @0x6c94c: runtime-built _enAbledKeywordIdx
        // @0xb2d84 (in-game: enabled-only tiers; out-of-game leaves never open
        // here — the collection view owns that list). setMenu(3,7)+setPage(21).
        rop3Shell.leaf.category = 0;
        rop3Shell.leaf.ids = rop3BuildKeywordIds(0, true);
        rop3Shell.leaf.cursor = 0;
        const firstId = rop3Shell.leaf.ids[0];
        const firstSw = firstId !== undefined ? rop3SafeSwitch(() => getSwitchKeywordRop3(g, firstId)) : null;
        title = firstSw !== null && firstSw >= 2 && firstId !== undefined
          ? rop3ShellCatalog(getKeywordSubect, firstId)
          : null;
        extra = `cursor:0:total:${rop3Shell.leaf.ids.length}:bit:${firstSw}`;
        rop3Shell.leaf.nb = { view: 'keyword', kw: nbKeywordOpen({ inGame: true, ...rop3NbKwCtx() }), imgShown: false, kwTouchPages: [8, 9] };
      } else if (kind === 'timeline') {
        if (g) incTimeLCntRoP3(g); // TimeLine_OnMsgOpen @0x54f08, before Init
        const dscId = rop3TimelineCursorDsc();
        title = rop3ShellCatalog(getTimeLineDsc, dscId);
        extra = `dsc:${dscId}`;
        // TimeLine_OnMsgOpen(0, 1) @0x54ef4 (menu): Init over _iTimeChar/TimeCurIdx.
        rop3Shell.leaf.nb = { view: 'timeline', tl: nbTimeLineOpen({ quick: false, charCurIdx: g?.timeCharCurIdx | 0, timeCurIdx: g?.timeTimeCurIdx | 0 }) };
        rop3Shell.leaf.paper = createPaperMachine({ inGame: () => rop3GameStarted, skipAnim: () => rop3OptionCells()[8] === 1 });
        rop3Shell.leaf.paper.changePaperState(9); // TimeLine_OnMsgOpen @0x54fac: GameMenu_changePaperState(9)
        if (g && typeof rop3GameStarted === 'boolean' && !rop3GameStarted && typeof rop3PlayClock === 'object' && rop3PlayClock !== null && rop3PlayClock.paused === 0 && typeof playtimePauseRoP3 === 'function') {
          rop3PauseForTitleTimeline(g);
        }
      } else if (kind === 'sys') {
        title = rop3ShellText('t/T_GM', 0);
        extra = `rows:${ROP3_SYS_ROWS.length}`;
        // SysMenu_OnMsgOpen @0x555e8-@0x555f4 zeroes _iQuickSaveState and
        // _iSaveStep on EVERY entry: a notice parked by the CLR bypass is
        // cancelled, never resumed.
        try { rop3Host.saves.sysMenuOpen(); } catch { /* adapter without saves */ }
        rop3Shell.leaf.paper = createPaperMachine({ inGame: () => rop3GameStarted, skipAnim: () => rop3OptionCells()[8] === 1 });
        rop3Shell.leaf.paper.changePaperState(9); // SysMenu_OnMsgOpen @0x55698
        rop3Shell.leaf.cursor = 0;
        rop3Shell.leaf.cm = { action: 1, cell: 0 };
      } else if (kind === 'opt') {
        // OptMainMenu_OnMsgOpen(1) @0x557a8: setMenu(4) + synch + CMEff (0,1)
        // and (1, 2*sel[9]+0xf). The BGM release belongs to the Sound page
        // (OptSndMenu_OnMsgOpen @0x53ab8), not this navigation page.
        const st = Object.assign(createRoP3OptState({ sel: rop3OptionCells(), inGame: true }), { policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() });
        st.sel = rop3OptionCells();
        rop3OptOpenMain(st, true); // paper 9 + gmUiState 5 ride rop3OpenTabLeaf
        rop3Shell.leaf.st = st;
        title = rop3ShellText('t/T_GM', 0);
        extra = 'rows:4';
      } else if (kind === 'item') {
        // QuickMenu (HUD '3' 0x33): QuickMenu_OnMsgOpen(1, 1) @0x89dbc — the
        // native eight-state machine (src/packs/rop3/render/quickmenu.js) over the
        // _bag words (16 slots, -1 empty); the open selection is the LAST item.
        const bag = Array.isArray(g.itemSlots) ? g.itemSlots : [];
        rop3Shell.leaf.bag = [...bag];
        rop3Shell.leaf.armedSlot = null;
        const q = rop3QmFresh();
        rop3ItemEventOccur = false; // QuickMenu_OnMsgOpen @0x89ecc
        const calls = rop3QmOpen(q, 1, 1, rop3QmCtx(q));
        // Consume the counter trace only where OnMsgOpen's a0!=0 arm emits it (@0x89ea0) and the Cursor_setShow(0) of @0x89e40; repaint, key and close traces never increment it.
        for (const [name, arg] of calls) {
          if (name === 'GameData_incInvenCnt') incInvenCntRoP3(g);
          // [P3-C43] QuickMenu_OnMsgOpen @0x89e3c-@0x89e40: Cursor_setShow(0) — the bag hides the room cursor
          else if (name === 'Cursor_setShow') { try { ROP3W.cursorSetShow(rop3.session.world3, arg); } catch { /* no world */ } }
          else if (name === 'GameFrame_TimerPause' || name === 'GameFrame_RTimerPause' || name === 'RTimerPause') {
            try { rop3Session.pauseRoP3Timers(true); } catch { /* no session */ }
          }
        }
        rop3Shell.leaf.qm = q;
        rop3Shell.leaf.cursor = q.sel;
        // QuickMenu_initFrame @0x87e64 zeroes the MainFrame frame counter
        // inside the room Process; the SAME frame's Render still reads 0.
        rop3.session.resetMainFrameCount?.();
        q.firstPaint = true;
        rop3QmCapture();
        const selName = q.sel >= 0 && q.bag[q.sel] !== -1 ? rop3ItemData?.itemById.get(q.bag[q.sel])?.name ?? null : null;
        title = selName;
        extra = `cursor:${q.sel}:bag:${bag.length}`;
      }
      const native = ROP3_LEAF_NATIVE[kind] ?? null;
      const mot = native && PAPER_OPEN_MOTIONS[native] !== undefined ? PAPER_OPEN_MOTIONS[native] : -1;
      const trail = mot === -1 ? ['hidden'] : rop3SettlePaper(createPaperMachine({}), mot);
      d.rop3Leaf = kind;
      if (title !== null) d.rop3LeafTitle = title;
      else delete d.rop3LeafTitle;
      if (extra !== null) d.rop3LeafExtra = extra;
      else delete d.rop3LeafExtra;
      d.rop3LeafPaper = trail.join('>');
      if (rop3Shell.leaf.nb && (kind === 'char' || kind === 'keyword' || kind === 'timeline') && typeof rop3NbPublish === 'function') rop3NbPublish(rop3Shell.leaf);
      // MissionMenu_OnMsgOpen @0x87a94/@0x87a9c/@0x87acc and
      // TimeLine_OnMsgOpen @0x54fb8/@0x54ff0-@0x54ff8 pause at the actual
      // owner-entry call, not on the next pump's delayed playtime slice.
      if (typeof rop3PauseOwnerClocks === 'function') {
        if (kind === 'mission' || kind === 'timeline') rop3PauseOwnerClocks();
      }
      return `leaf:${kind}`;
    }
    function rop3PreGameSelectTab(tab, via) {
      if (tab === 1 && !rop3CollResLoaded) {
        // ORIGINAL-BUG P3-S07-R2-09: Cold options tab shortcut to KeywordMenu bypasses CollMain_loadRes; CSV_getByte @0x6a6b8 fails on unloaded _pItemData[6] (DI_06)
        if (typeof rop3PatchEnabled === 'function' && rop3PatchEnabled('ROP3-B03', 'rop3PreGameSelectTab', { tab, via })) {
          rop3CollResLoaded = true;
        } else {
          const error = new TypeError('CSV_getByte: unloaded _pItemData[6] (DI_06)');
          rop3HaltNativeFault(error);
          throw error;
        }
      }
      if (rop3Shell.titleLeaf) rop3CloseTitleLeaf(`title-opt:${via}`);
      if (rop3Shell.leaf) rop3CloseLeaf(`leaf:${via}`);
      rop3Shell.menu = null;
      rop3GameMenu.cur = tab;
      let out = 'none';
      if (tab === 0) {
        rop3OpenCollection(false);
        rop3CollSetView('CharMenu', true);
        out = 'title-opt:char';
      } else if (tab === 1) {
        rop3OpenCollection(false);
        rop3CollSetView('KeywordMenu', true);
        out = 'title-opt:keyword';
      } else if (tab === 2) {
        rop3OpenLeaf('timeline', { fromMenu: false });
        out = 'title-opt:timeline';
      } else if (tab === 3) {
        rop3OpenTitleLeaf('opt');
        out = 'title-opt:opt';
      } else if (tab === 4) {
        rop3OpenLeaf('sys', { fromMenu: false });
        out = 'title-opt:sys';
      }
      return out;
    }
    /** Same-tab key -5: the tab's leaf opens (every leaf restarts the paper). */
    function rop3OpenTabLeaf(tab) {
      (() => { if (typeof clearRop3NotebookHold === 'function') clearRop3NotebookHold(); })();
      const kind = ROP3_TAB_LEAF[tab] ?? null;
      if (!kind) {
        canvas.dataset.rop3MenuKey = `none:tab${tab}`;
        return 'none';
      }
      rop3GameMenu.cur = tab;
      if (!rop3GameStarted) {
        return rop3PreGameSelectTab(tab, 'open');
      }
      const menu = rop3Shell.menu;
      // GameMenu_select @0x55c88 accepts OK in UI2 and changes to UI5: the
      // close interrupt supersedes the pending close (no persistent flag).
      if (menu) { menu.closing = null; menu.ui.changeGmUiState(5); menu.uiFrom = 5; }
      const out = rop3OpenLeaf(kind, { fromMenu: true });
      if (menu) {
        const native = ROP3_LEAF_NATIVE[kind];
        const mot = PAPER_OPEN_MOTIONS[native];
        menu.paper.changePaperState(mot);
        canvas.dataset.rop3MenuPaper = `${mot}:restart`;
      }
      canvas.dataset.rop3MenuKey = `tab:${tab}:${out}`;
      return out;
    }
    /** GameMenu_checkTouchPoint @0x565d8 host side: pages 0/1/2 (GameMenu_OnMsgOpen @0x591dc-@0x591f8)
     *  through the committed outcome table (cursor moves to state 4, same-tab or 15007 emits -5,
     *  15005/15006 close with -16). */
    function rop3GameMenuTap(lx, ly) {
      const d = canvas.dataset;
      const menu = rop3Shell.menu;
      if (!menu) return 'none';
      let act = -1; // first hit over the attached pages, in attach order (stu walk)
      for (const p of ROP3_GM_TD_PAGES) { act = rop3BankAct('td/T_D_GM', p, lx, ly); if (act !== -1) break; }
      if (act === -1) {
        d.rop3MenuKey = 'miss';
        return 'miss';
      }
      const out = gameMenuActOutcome(act, { state: menu.ui.gmUiState, selectPopup: rop3SelectPopupLive(), currentTab: menu.tab }); // GameMenu_checkTouchPoint @0x5664c-@0x56664: acts > 15002 dropped over a select
      if (out.kind === 'drop') {
        d.rop3MenuKey = `drop:${act}`;
        return 'drop';
      }
      if (out.kind === 'cursor') {
        menu.tab = out.tab;
        menu.box.tab = out.tab;
        menu.ui.changeGmUiState(out.state); // state 4: 3 native frames (rop3GameMenuSlice)
        menu.uiFrom = 4;
        d.rop3MenuTab = String(menu.tab);
        d.rop3MenuUi = `4->${menu.ui.gmUiState}:anim`;
        d.rop3MenuKey = `tab:${menu.tab}`;
        return `tab:${menu.tab}`;
      }
      if (out.kind === 'key' && out.key === -5) return rop3OpenTabLeaf(menu.tab);
      if (out.kind === 'key' && out.key === -16) return rop3FadeCloseGameMenu('key:-16');
      d.rop3MenuKey = `none:${act}`;
      return 'none';
    }
    /** GameMenu_KeyPressed LEFT/RIGHT arm @0x56548-@0x565a4: refused while the menu closes (gmUiState 2,
     *  @0x56550-@0x56558), MenuFrame_keyLeftRight over the five tabs (@0x5656c), [U-GM] the select-popup
     *  snap 3 -> 0 / 4 -> 2 (@0x56570-@0x56598), then changeGmUiState(4) (@0x5659c-@0x565a4). */
    function rop3GameMenuLeftRight(goRight) {
      const d = canvas.dataset;
      const menu = rop3Shell.menu;
      if (!menu) return 'none';
      if (menu.ui.gmUiState === 2) {
        d.rop3MenuKey = 'refuse:state2';
        return 'refuse:state2';
      }
      if (menu.outOfGame && rop3GameMenu.count === 0) {
        // ORIGINAL-BUG P3-S07-19: uninitialised _gameMenu.count (0) causes __aeabi_idiv0 in MenuFrame_shiftCurSel3 @0x772e8, storing cur +- 1 unbounded without range check
        const next = rop3GameMenu.cur + (goRight ? 1 : -1);
        menu.tab = next;
        menu.box.tab = next;
        rop3GameMenu.cur = next;
        menu.ui.changeGmUiState(4);
        menu.uiFrom = 4;
        d.rop3MenuUi = '4->4:anim';
        d.rop3MenuTab = String(next);
        d.rop3MenuKey = `tab:${next}`;
        return `tab:${next}`;
      }
      const next = gameMenuTabSnap((rop3GameMenu.cur + (goRight ? 1 : 4)) % 5, rop3SelectPopupLive());
      menu.tab = next;
      menu.box.tab = next;
      rop3GameMenu.cur = next;
      menu.ui.changeGmUiState(4); // 3 native frames (rop3GameMenuSlice)
      menu.uiFrom = 4;
      d.rop3MenuUi = '4->4:anim';
      d.rop3MenuTab = String(next);
      d.rop3MenuKey = `tab:${next}`;
      return `tab:${next}`;
    }
    /** GameMenu_LeftRight @0x56318 (CharMenu / KeywordMenu / TimeLine / SysMenu '1'/'3' and the
     *  OptMainMenu trace): MenuFrame_keyLeftRight @0x56348, [U-GM] the select-popup snap
     *  (@0x5634c-@0x56380), then GameMenu_select(cursor) @0x56390. */
    function rop3LeafLeftRight(goLeft) {
      const menu = rop3Shell.menu;
      if (!menu) return 'none';
      return rop3LeafSelectTab(gameMenuTabSnap((menu.tab + (goLeft ? 4 : 1)) % 5, rop3SelectPopupLive()));
    }
    // [rop3-host-r4]
    /** SysMenu_select @0x5674c for the cursor row (tap on the cursor row, or OK). */
    function rop3SysActivate(r) {
      const d = canvas.dataset;
      const row = ROP3_SYS_ROWS[r] ?? null;
      d.rop3MenuKey = `leaf:sys:row:${row?.action ?? r}`;
      if (row?.action === 'resume') {
        // [S07-R2-12] Defer manual save notice whenever SysMenu relinquishes ownership
        if (typeof rop3Host !== 'undefined' && rop3Host.saves?.quickSavePopup) rop3Host.saves.quickSavePopup.deferred = true;
        // ORIGINAL-BUG P3-S07-19: pre-game SysMenu_select row 0 calls GameMenu_Close -> GameFrame_SetElementFunc with no game world loaded
        if (!rop3GameStarted && typeof rop3PatchEnabled === 'function' && rop3PatchEnabled('ROP3-B02', 'rop3SysActivate:resume')) {
          rop3Shell.leaf = null;
          rop3Shell.menu = null;
          return 'sys:resume:blocked-pregame';
        }
        return rop3CloseGameMenu('sys:resume');
      }
      if (row?.action === 'save') {
        // SysMenu_select row 1 @0x56774: step 0 opens (the machine's mode-0
        // gate + 0x10 prompt); a nonzero _iSaveStep re-select closes the
        // standing notice (@0x567d4 -> @0x56800-@0x5680c) and 2/3/4 do
        // nothing. A manual notice is not modal for the System key owner.
        if (!rop3GameStarted && typeof rop3PatchEnabled === 'function' && rop3PatchEnabled('ROP3-B02', 'rop3SysActivate:save')) {
          return 'sys:save:blocked-pregame';
        }
        if (rop3Host.saves?.quickSavePopup) {
          rop3Host.saves.handleKey('OK');
          return 'sys:save';
        }
        requestRoP3QuickSave({ mode: 0 }); // SysMenu_select row 1 @0x56774: the machine's mode 0 owns the _isNoSave gate and the 0x10 prompt
        // ORIGINAL-BUG P3-S07-19: pre-game SysMenu_select row 1 runs SysMenu_ProcessSave -> GameData_saveType(0) without _bInGame check, overwriting stored save data with live pre-game globals
        return 'sys:save';
      }
      // HelpMenu / QuitGame Yes/No (t/T_SYS 0/1) through the owned surfaces.
      if (row?.action === 'help') {
        // [S07-R2-12] Defer manual save notice when leaving SysMenu for Help
        if (typeof rop3Host !== 'undefined' && rop3Host.saves?.quickSavePopup) rop3Host.saves.quickSavePopup.deferred = true;
        if (!rop3GameStarted) {
          // ORIGINAL-BUG P3-S07-19: pre-game SysMenu_select row 2 calls HelpMenu_OnMsgOpen(1) with _bInGame==0, opening out-of-game Help (paper 0xf, stu page 0x14), and CLR calls MainMenu_OnMsgOpen(0) returning to title main menu
          rop3Shell.leaf = null;
          return rop3OpenTitleLeaf('help');
        }
        return mountRoP3SysHelp();
      }
      if (row?.action === 'quit') {
        // [S07-R2-12] Defer manual save notice when leaving SysMenu for Quit
        if (typeof rop3Host !== 'undefined' && rop3Host.saves?.quickSavePopup) rop3Host.saves.quickSavePopup.deferred = true;
        return mountRoP3SysQuitAsk();
      }
      return `sys:${row?.action ?? 'none'}`;
    }
    /** [P3-C27 A-01] HelpMenu_setText @0x527fc -> MenuFrame_initPageText @0x781ac:
     *  Text_getText(2, page + 1) @0x52848 wrapped at width 0xc6 (@0x528a4) via
     *  HF_GetLineCount @0x782ec -> _pageText.lines @0x782f0, _pageText.scroll := 0
     *  @0x78250, _pageText.maxScroll @0x7826c-@0x7828c (step 6 when _iOptionSel[7]==1
     *  else 2 @0x7824c-@0x78264). Synchronous on open and every key/tap page change. */
    function rop3HelpLines(page) {
      const text = rop3ShellText('t/T_HELP_Android', (page & 7) + 1);
      return text ? rope3LineCount(text, 0xc6) : 0;
    }
    function rop3HelpSetText(h, page = h?.page ?? 0) {
      const next = ((page % 8) + 8) % 8;
      const step = rop3OptionCells()[7] === 1 ? 6 : 2;
      const lines = rop3HelpLines(next);
      h.page = next;
      h.scroll = 0;
      h.lines = lines;
      h.maxScroll = rop3HelpPageScroll(lines, { step });
      return h;
    }
    /** SysMenu_select row 2 @0x567b8: HelpMenu_OnMsgOpen(1) @0x52cdc (paper
     *  0xa @0x52d08, 8 pages, page 0 text) + changeGmUiState(7) @0x567c8. */
    function mountRoP3SysHelp() {
      if (typeof rop3Host !== 'undefined' && rop3Host.saves?.quickSavePopup) rop3Host.saves.quickSavePopup.deferred = true;
      const leaf = rop3Shell.leaf;
      if (leaf) {
        leaf.subLeaf = 'help'; // the SysMenu cursor survives (SysMenu_OnMsgOpen(0) on return)
        leaf.touchGen = (leaf.touchGen ?? 0) + 1; // HelpMenu_OnMsgOpen(1) @0x52d78 -> stuSetPage(0x17) @0x90154 clears the stored act
        leaf.help = rop3HelpSetText({ page: 0, scroll: 0, lines: 0 }, 0);
      }
      const menu = rop3Shell.menu;
      if (menu) { menu.paper.changePaperState(0x0a); menu.ui.changeGmUiState(7); menu.uiFrom = 7; }
      else if (leaf?.paper) { leaf.paper.changePaperState(0x0a); }
      const d = canvas.dataset;
      d.rop3SysSub = 'help';
      d.rop3MenuKey = 'leaf:sys:help';
      return 'subleaf:help';
    }
    /** HelpMenu_KeyPressed -16 @0x595e4: DetailMenu_Close @0x59224 ->
     *  GameMenu_closePaperMot @0x521f8 (0xe -> 0xb, settling back to the
     *  SysMenu sheet 0xd) then SysMenu_OnMsgOpen(0) @0x555cc (state 9,
     *  changeCMCursorEff(0, 1)). */
    const ROP3_CLOSE_PAPER = Object.freeze({ 6: 5, 7: 4, 8: 3, 0x0d: 0x0c, 0x0e: 0x0b, 0x11: 0x10 });
    function rop3CloseSysHelp(via) {
      const leaf = rop3Shell.leaf;
      const menu = rop3Shell.menu;
      rop3Host.saves?.resetQuickSave?.(); // SysMenu_OnMsgOpen @0x555f0-0x555f4: _iSaveStep=_iQuickSaveState=0
      if (leaf) { leaf.subLeaf = null; leaf.help = null; leaf.cm = { action: 1, cell: 0 }; leaf.touchGen = (leaf.touchGen ?? 0) + 1; }
      if (menu) {
        const next = ROP3_CLOSE_PAPER[menu.paper.paperMot];
        if (next !== undefined) menu.paper.changePaperState(next);
        menu.ui.changeGmUiState(9); menu.uiFrom = 9;
      } else if (leaf?.paper) {
        const next = ROP3_CLOSE_PAPER[leaf.paper.paperMot];
        if (next !== undefined) leaf.paper.changePaperState(next);
      }
      canvas.dataset.rop3SysSub = 'none';
      canvas.dataset.rop3MenuKey = via;
      return 'help:close';
    }
    function rop3DetailMenuClose(via = 'close') {
      // ORIGINAL-BUG P3-S07-19: DetailMenu_Close @0x59224 returns to GameMenu strip and GameMenu_Close @0x5671c calls GameFrame_SetElementFunc with no game world loaded
      const cur = rop3GameMenu.cur;
      const box = {
        get tab() { return rop3GameMenu.cur; },
        set tab(v) { rop3GameMenu.cur = v; },
      };
      const ui = createGmUiMachine({ tab: () => box.tab, skipAnim: () => rop3OptionCells()[8] === 1, selectPopup: () => false });
      const paper = createPaperMachine({ inGame: () => rop3GameStarted, skipAnim: () => rop3OptionCells()[8] === 1 });
      ui.changeGmUiState(3); // GameMenu_changeGmUiState(3) @0x59270
      const prevMot = rop3Shell.leaf?.paper?.paperMot ?? 0xd;
      const closeMot = ROP3_CLOSE_PAPER[prevMot] ?? 0x0c;
      paper.changePaperState(closeMot); // GameMenu_closePaperMot @0x521f8
      rop3Shell.leaf = null;
      rop3Shell.menu = {
        get tab() { return rop3GameMenu.cur; },
        set tab(v) { rop3GameMenu.cur = v; if (rop3GameStarted) rop3GameMenu.count = 5; },
        box, ui, paper, snapshot: null, uiFrom: 3, outOfGame: !rop3GameStarted,
      };
      const d = canvas.dataset;
      d.rop3Leaf = 'closed';
      d.rop3Menu = 'open';
      d.rop3MenuTab = String(cur);
      d.rop3MenuKey = via;
      return 'menu:open';
    }
    /** SysMenu_select row 3 @0x567a8: QuitGame_OnMsgOpen @0x526e8 (_isYesNoLSel
     *  := 0 — 아니오 under the cursor — changeCMCursorEff(0, 3), paper 0xa)
     *  + changeGmUiState(7). */
    function mountRoP3SysQuitAsk() {
      if (typeof rop3Host !== 'undefined' && rop3Host.saves?.quickSavePopup) rop3Host.saves.quickSavePopup.deferred = true;
      const leaf = rop3Shell.leaf;
      if (leaf) {
        leaf.subLeaf = 'quit';
        leaf.touchGen = (leaf.touchGen ?? 0) + 1; // QuitGame_OnMsgOpen @0x526e8 re-pages the stu element: the stored act is cleared
        leaf.yesno = createYesNo({ isYesNoLSel: 0 });
        leaf.cm = { action: 3, cell: 0 };
      }
      const menu = rop3Shell.menu;
      if (menu) { menu.paper.changePaperState(0x0a); menu.ui.changeGmUiState(7); menu.uiFrom = 7; }
      else if (leaf?.paper) { leaf.paper.changePaperState(0x0a); }
      const d = canvas.dataset;
      d.rop3SysSub = 'quit';
      d.rop3MenuKey = 'leaf:sys:quit';
      return 'subleaf:quit';
    }
    // [rop3-parity-title-menu] OptMainMenu + the Sound/Graphics/Speed pages
    // (src/packs/rop3/render/optmenu.js returns the native call trace; the host
    // executes it). _iOptionSel lives for the session; cells 0..2 seed from
    // and drive the audio adapter, the rest are the native factory values.
    let rop3OptCells = null;
    let rop3OptSms = 0; // _iDidAgreeSmsCnt (o_g byte 10, carried untouched)
    /** GameData_loadOptData @0x4dbac: the "o_g" cells (or the migrated lane /
     *  setFirst), each run through OptMainMenu_setValue — cells 0..2 land on
     *  the audio adapter silently, cell 6 is the stored default fps. */
    function rop3OptionCells() {
      if (!rop3OptCells) {
        let cells = [...ROP3_OPTION_FIRST];
        try {
          const loaded = rop3Host.saves.loadOptData?.();
          if (loaded && Array.isArray(loaded.sel) && loaded.sel.length === 10) { cells = [...loaded.sel]; rop3OptSms = loaded.didAgreeSmsCnt ?? 0; }
        } catch { /* storage absent: factory cells */ }
        rop3OptCells = cells;
        try {
          rop3Host.audio.adoptOptionCells?.({ volumeLevel: cells[0] ? 5 : 0, bgmEnabled: cells[1] !== 0, sfxEnabled: cells[2] !== 0 });
        } catch { /* adapter best-effort */ }
      }
      return rop3OptCells;
    }
    /** T_D_GM pages the sub-pages set (stuSetPage: OptSndMenu @0x53bd4 0x11 —
     *  the on/off page —, OptGrpMenu @0x52fe8 0x12, OptSpdMenu @0x52eb0 0x13). */
    const ROP3_OPT_TD_PAGE = Object.freeze({ snd: 0x11, grp: 0x12, spd: 0x13 });
    const ROP3_OPT_NATIVE_KEY = Object.freeze({ up: -1, down: -2, left: -3, right: -4, OK: -5, CLR: -16, 1: 0x31, 3: 0x33, 5: 0x35 });
    function rop3LeafSelectTab(tab) {
      rop3GameMenu.cur = tab;
      if (rop3GameStarted) rop3GameMenu.count = 5;
      const menu = rop3Shell.menu;
      if (!menu) return 'none';
      menu.tab = tab;
      menu.box.tab = tab;
      canvas.dataset.rop3MenuTab = String(tab);
      return rop3OpenTabLeaf(tab);
    }
    function rop3OptExec(calls, via) {
      const d = canvas.dataset;
      const menu = rop3Shell.menu;
      let out = `opt:${via}`;
      const audio = (e) => { try { rop3Host.audio.handle(e); } catch { /* reducer */ } };
      const duplicateCount = (() => (typeof countRop3OptPlayBg === 'function' ? countRop3OptPlayBg(calls) : 0))();
      for (const [name, arg] of calls) {
        if (name === 'res_freeBGMSound') audio({ type: 'menu', menu: 'options', phase: 'open' });
        else if (name === 'SM_StopSound') { try { rop3Host.audio.stopSound?.(); } catch { /* adapter best-effort */ } } // -> StopBgmSound @0x8a3c8
        // ORIGINAL-BUG P3-S16-R2-04: OptSndMenu_KeyPressed @0x59d70 and @0x59c00 both execute SM_PlayBg on Back in-game; do not coalesce.
        else if (name === 'SM_PlayBg') audio({ type: 'menu', menu: 'options', phase: 'close', duplicateCount });
        // On/off volume (row 0): the cell is 0/1; the Java-side level of the
        // on state is outside the guest, so ON keeps the adapter's full level.
        else if (name === 'SM_SetVolume') audio({ type: 'options', row: 0, value: arg ? 5 : 0 });
        else if (name === 'SM_SetPlayBGM') audio({ type: 'options', row: 1, value: arg });
        else if (name === 'SM_SetPlayEff') audio({ type: 'options', row: 2, value: arg });
        else if (name === 'SM_Vibrator') { if (rop3OptionCells()[9]) { try { globalThis.navigator?.vibrate?.(arg); } catch { /* no vibrator */ } } }
        else if (name === 'MyTimer_changeDefaultFps') d.rop3OptionFps = String(arg);
        else if (name === 'GameData_saveType') {
          // OptMainMenu_ifChangeThenSave @0x533d4 -> GameData_saveType(4)
          // @0x4f17c -> GameData_saveOptData @0x4e228: the 11-byte "o_g".
          try { rop3Host.saves.saveOptData?.({ sel: rop3OptionCells(), didAgreeSmsCnt: rop3OptSms }); } catch { /* best-effort */ }
        } else if (name === 'GameMenu_changePaperState') menu?.paper.changePaperState(arg);
        else if (name === 'GameMenu_changeGmUiState') { if (menu) { menu.ui.changeGmUiState(arg); menu.uiFrom = arg; } }
        else if (name === 'GameMenu_closePaperMot') {
          const next = menu ? ROP3_CLOSE_PAPER[menu.paper.paperMot] : undefined;
          if (next !== undefined) menu.paper.changePaperState(next);
        } else if (name === 'GameMenu_OnMsgOpen') out = rop3CloseLeaf(`leaf:opt:${via}`); // DetailMenu_Close back to the strip
        else if (name === 'GameMenu_LeftRight') {
          if (menu) return rop3LeafLeftRight(arg === 0x31); // GameMenu_LeftRight @0x56318
        } else if (name === 'GameMenu_select') return rop3OptTabSelect(arg); // ORIGINAL-BUG P3-S15-08: OptMainMenu_checkTouchPoint @0x55f04/@0x55f90 switches the tab without OptMainMenu_outMenu, so it never saves
        else if (name === 'MainFrame_KeyPressed') return rop3OptKeyNative(arg, `${via}>key:${arg}`);
      }
      const st = rop3Shell.leaf?.kind === 'opt' ? rop3Shell.leaf.st : null;
      if (st) {
        d.rop3OptPage = st.page;
        d.rop3OptCursor = String(st.cur[st.page]);
        d.rop3OptSel = st.sel.join(',');
      }
      d.rop3MenuKey = `leaf:opt:${via}`;
      return out;
    }
    function rop3OptTabSelect(arg) {
      if (rop3PatchEnabled('ROP3-B07', 'rop3OptExec:tabSave', { tab: arg })) {
        try { rop3Host.saves.saveOptData?.({ sel: rop3OptionCells(), didAgreeSmsCnt: rop3OptSms }); } catch { /* best-effort */ }
      }
      return rop3LeafSelectTab(arg);
    }
    function rop3OptKeyNative(key, via) {
      const st = rop3Shell.leaf?.kind === 'opt' ? rop3Shell.leaf.st : null;
      const menu = rop3Shell.menu;
      if (!st || !menu) return 'none';
      const prevPage = st.page;
      const calls = rop3OptKey(st, key, { paperMot: menu.paper.paperMot, isMoving: isMovingPaperMot, policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() });
      // stuSetPage @0x90154 -> MainFrame_ElementPointXY @0x6e298 -> MainFrame_initTouchPoint @0x6e1d8 -> stuInitActCode: an Options page change drops the stored act (a new touch-page generation)
      if (st.page !== prevPage) rop3Shell.leaf.touchGen = (rop3Shell.leaf.touchGen ?? 0) + 1;
      return rop3OptExec(calls, via);
    }
    // [rop3-parity-title-menu] QuickMenu (HUD '3') — the native state machine
    // (src/packs/rop3/render/quickmenu.js) returns the guest call trace; the host
    // runs it onto the I1 item drivers (src/game/rop3/items3.js via the
    // session confirm* seams) and the room cursor.
    function rop3QmRoster() { // GameData_getCountEnableChar(0) @0x4c98c: pass-switch chars, the hero skipped
      const g = rop3.session.game;
      const out = [];
      for (let i = 0; i < 10; i += 1) {
        if (i === (g.heroChar ?? 0)) continue;
        let on = 0;
        try { on = getSwitchPassCharRop3(g, i); } catch { on = 0; }
        if (on & 0xff) out.push(i);
      }
      return out;
    }
    function rop3QmFresh() {
      const g = rop3.session.game;
      const bag = Array.isArray(g.itemSlots) ? g.itemSlots : [];
      const roster = rop3QmRoster();
      return {
        bag: Array.from({ length: 16 }, (_, i) => (Number.isInteger(bag[i]) ? bag[i] : -1)),
        state: 1, sel: 0, cur0: 0, count4: 0, held6: 0, init8: 0, anim: 0, disasm: -1, mergeItem: -1, partner: -1,
        menuCur: 0, chars: roster.length, passCur: 0, frame: 0, loop: 0, cursorItem: -1,
        cm: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], roster,
      };
    }
    /** _isItemEventOccur @0xbf24d: set by QuickMenu_changeItemOccurEvt @0x87e44,
     *  QuickMenu_MergeDisasmSuc @0x87dfc and the PassKey arm @0x89384; its only
     *  reader GameFrame_SetElementFunc @0x50430 clears it and runs
     *  EventMgr_checkAndDoEvent(-1, 2) (@0x50454) — the generic trigger on the
     *  reserved SET_ELEMENT_FUNC chunk 2. */
    let rop3ItemEventOccur = false;
    function rop3GameFrameSetElement() {
      if (rop3GameStarted) rop3SetElementFrameRate();
      // [P3-C23] GameFrame_SetElementFunc @0x503c8-@0x503f0 / @0x50484-@0x50488:
      // _isSituOn -> setSituDraw(1) (the slide restarts) BEFORE the item event
      // (@0x50454). GameMenu_Close over a parked select returns through
      // EventMgr_OnMsgEvent (@0x56724-@0x56748), never SetElementFunc: re-arm
      // only when the room is idle.
      try {
        const sess = rop3.session;
        if (rop3GameStarted && sess.wait === null && (sess.funcQueue?.length ?? 0) === 0) {
          sess.situReenter();
          if (sess._world3Key !== undefined) sess._world3Key = null; // GameFrame_SetElementFunc @0x503d8..0x503e8
        }
      } catch { /* a blocked VM keeps its banner */ }
      if (!rop3ItemEventOccur) return;
      rop3ItemEventOccur = false;
      canvas.dataset.rop3ItemEventOccur = '0';
      try {
        const sess = rop3.session;
        if (sess.wait === null && (sess.funcQueue?.length ?? 0) === 0) {
          sess.dispatchReserved(2);
          canvas.dataset.rop3ItemEventDispatch = 'chunk2';
        } else canvas.dataset.rop3ItemEventDispatch = `busy:${sess.wait}`;
      } catch (error) { canvas.dataset.rop3ItemEventDispatch = `error:${String(error?.message ?? error).slice(0, 120)}`; }
    }
    /** [P3-C23] TimerPause(1)'s banking half (accum += now - start
     *  @0x5011c-@0x50138) for an input-instant pause: charge the pump's
     *  unconsumed room wall once onto the RUNNING clocks and consume it (the
     *  sub-ms remainder carries). Same arithmetic as the quicksave seam's first
     *  block (rop3Session.pauseRoP3Timers); that seam is left untouched because
     *  tests/rop3-timer-map-faithful.test.js pins its text. */
    function rop3BankRoomWall() {
      const pendMs = typeof rop3RoomWallPendingMs === 'number' && Number.isFinite(rop3RoomWallPendingMs) ? rop3RoomWallPendingMs : null;
      if (pendMs === null) return;
      const wholeMs = Math.floor(pendMs);
      rop3RoomWallFracMs = pendMs - wholeMs;
      rop3RoomWallPendingMs = undefined;
      if (wholeMs !== 0) rop3.session.bankRoP3Timers(wholeMs);
    }
    /** [P3-C23] HUD '*' (T_D_IG act 15006 -> GameFrame_checkTouchPoint @0x4f880
     *  `mov r0,#0x2a` -> MainFrame_KeyPressed) and the keypad '*': GameFrame_KeyProc
     *  0x2a @0x5106c. Only the GameFrame element's KeyProc owns it, so a shell
     *  element (GameMenu, leaves, minigame, the in-room save notice) refuses it;
     *  the VM seam applies the KeyProc entry gates, TimerPause(1)+RTimerPause(1)
     *  and the _isSituOn-gated chunk-4 dispatch. Returns the verdict. */
    function rop3SituationKey() {
      if (!rop3GameStarted) return 'not-started';
      if (rop3Shell.menu || rop3Shell.leaf || rop3Mini || rop3Host.saves?.quickSavePopup) return 'refused';
      let out;
      try {
        const sess = rop3.session;
        if (sess.wait === null && (sess.funcQueue?.length ?? 0) === 0 && sess.world3KeyGate().open) rop3BankRoomWall();
        out = sess.situKey();
      } catch (error) { return `error:${String(error?.message ?? error).slice(0, 120)}`; }
      if (out.fired) publishRoP3VmState();
      return out.verdict;
    }
    function rop3QmCtx(q) {
      const sess = rop3.session;
      return {
        // EventMgr_isNtPopup: the item notice over the bag (merge/disasm result).
        nt: sess?.wait === 'popup',
        policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))(),
        // Item_checkGetItemList @0x69d2c: 1 while another result notice
        // follows. The descriptor, not the event wait, answers: the notice
        // OK clears it at key time and the EventMgr frame retires the wait
        // later (vm-rop3 dismissPopup).
        checkGetItemList: () => { try { sess.dismissPopup(); } catch { /* popup gone */ } return sess.popup !== null ? 1 : 0; },
        disasmOf: (item) => { const v = rop3ItemData?.itemById.get(item)?.disAsm; return Number.isInteger(v) ? v : -1; },
        charAt: (i) => q.roster?.[i] ?? -1,
        // QuickMenu_initFrame @0x87e6c -> MainFrame_InitFrame @0x6e4c4: the
        // full bag open resets the pack-3 global MainFrame word (S21-03).
        mainFrameReset: () => rop3.session.mainFrameReset(),
      };
    }
    let rop3QmBusy = false;
    function rop3QmCapture() {
      const leaf = rop3Shell.leaf;
      rop3.captureQuickMenuSnapshot()
        .then((snap) => {
          if (rop3Shell.leaf === leaf && leaf) {
            leaf.qmSnapshot = snap;
            if (leaf.qm?.firstPaint) {
              rop3QuickMenuSlice(0);
            }
          }
        })
        .catch((error) => { canvas.dataset.rop3MenuError = String(error?.message ?? error); });
    }
    let rop3QuickMenuPendingTap = null;
    function rop3DeferQmTap(lx, ly) {
      const leaf = rop3Shell.leaf;
      const q = leaf?.qm;
      if (!q) return 'none';
      // MainFrame_setTouchPoint @0x6e0f4: only latches when signed X <= 0 (uninitialized or 0);
      // positive X rejects subsequent coordinates.
      if (!leaf.touchCoords || leaf.touchCoords.x <= 0) {
        leaf.touchCoords = { x: lx, y: ly };
      }
      // stuOnEvent @0x8fc5c: every press overwrites stu_info+0x10 (@0x8fda4) with matched act,
      // or -1 (@0x8fd74) on miss.
      let act = -1;
      try {
        const ctx = rop3QmCtx(q);
        if (ctx.nt) {
          act = -1;
        } else {
          for (const p of ROP3_QM_TD_PAGES[q.state] ?? []) {
            act = rop3BankAct('td/T_D_IG', p, lx, ly);
            if (act !== -1) break;
          }
        }
      } catch {
        act = -1;
      }
      leaf.touchAct = act;
      if (typeof rop3QuickMenuPendingTap !== 'undefined') {
        rop3QuickMenuPendingTap = { lx: leaf.touchCoords.x, ly: leaf.touchCoords.y };
      }
      canvas.dataset.rop3MenuTap = `qm:queued:${leaf.touchCoords.x},${leaf.touchCoords.y}`;
      return 'queued';
    }
    /** QuickMenu_Render @0x89b6c, one 50 ms frame. MainFrame_Process @0x6e4d8
     *  runs once per timer frame BEFORE the element render, so the bag page
     *  reads the SAME global MainFrame_Get() word the room animation and the
     *  Map_drawBgi parity gate read (S21-03): no bag-local counter. */
    function rop3QuickMenuSlice(elapsedMs = (typeof rop3FramePeriodMs !== 'undefined' ? rop3FramePeriodMs : 50)) {
      const leaf = rop3Shell.leaf;
      if (!leaf || leaf.kind !== 'item' || !leaf.qm || !leaf.qmSnapshot || rop3QmBusy) return;
      const q = leaf.qm;
      if (q.firstPaint) {
        q.firstPaint = false;
        q.frame = 0;
      } else {
        q.frame = rop3.session.mainFrameProcess();
      }
      canvas.dataset.rop3QmFrame = String(q.frame); // painted QuickMenu_Render frame (y = 5*frame-0x67)
      rop3QmBusy = true;
      const loopBeforeRender = q.loop !== 0;
      const ntPopup = rop3.session.wait === 'popup' ? (rop3.session.popup ?? null) : null;
      if (typeof rop3OwnerPaintStart === 'function') rop3OwnerPaintStart();
      const trackQmPaint = typeof rop3TrackActivePaint === 'function' ? rop3TrackActivePaint : (p) => p;
      // QuickMenu_Render @0x89cfc-@0x89d00: the notice is drawn INSIDE the
      // menu frame, before the action label (drawCurStateStr @0x89d00).
      const gm = rop3Content?.textBanks?.['t/T_GM']?.entries ?? [];
      trackQmPaint(rop3.paintQuickMenu({
        q, snapshot: leaf.qmSnapshot, nt: !!ntPopup, elapsedMs,
        // [P3-S21-13] a CLR during the bag's first i/MGR_QUICK/i/MGR_I load must
        // not repaint the retired bag over the restored room; the painter
        // re-checks this owner after every await and before any canvas write.
        isCurrent: () => rop3Shell.leaf === leaf && leaf.kind === 'item' && leaf.qm === q,
        popup: ntPopup,
        popupNames: {
          item: (id) => rop3ShellCatalog(getRoP3ItemName, id),
          char: (id) => rop3ShellCatalog(getCharName, id),
          keyword: (id) => rop3ShellCatalog(getKeywordSubect, id),
          profile: (id) => rop3ShellCatalog(getProfileSubect, id),
          message: (id) => gm[id] ?? null,
        },
        // [P3-S21-V02 / S11-04 / S19-01] EventMgr_drawDnArrow @0x42204 reads the
        // ONE global MainFrame word (0x42214-0x4221c) and shows the arrow while
        // remainder %10 <= 4 (@0x42220-0x42244); QuickMenu_Render reads the
        // same word through q.frame (set from MainFrame_Process above).
        popupFrameNo: ntPopup ? q.frame : null,
        text: (bank, id) => rop3ShellText(bank === 3 ? 't/T_GAME' : 't/T_GM', id) ?? '',
        itemName: (it) => rop3ShellCatalog(getRoP3ItemName, it) ?? '',
        itemDsc: (it) => rop3ShellCatalog(getRoP3ItemDsc, it) ?? '',
        charAt: (i) => q.roster?.[i] ?? -1,
        charName: (c) => rop3ShellCatalog(getCharName, c) ?? '',
        charJob: (c) => rop3ShellCatalog(getCharJob, c) ?? '',
      })
        .then((r) => {
          if (rop3Shell.leaf !== leaf || leaf.qm !== q) return;
          const loopConsumed = r?.loopConsumed === true || loopBeforeRender || leaf.qm?.loop !== 0 || r.calls.length > 0;
          if (loopConsumed) {
            // Quick_checkLoop @0x867e0 (0x86824 / 0x86844) clears XY/act via
            // MainFrame_initTouchPoint and returns 1 even on the final +/-1 -> 0
            // step, so QuickMenu_Render returns at 0x89c04 without consuming the
            // queued touch at 0x89c94.
            leaf.touchCoords = null;
            leaf.touchAct = -1;
            if (typeof rop3QuickMenuPendingTap !== 'undefined') rop3QuickMenuPendingTap = null;
            if (r.calls.length) rop3QmExec(r.calls, 'loop');
          } else {
            // QuickMenu_Render @0x89c84/@0x89d08: dispatch to
            // QuickMenu_checkTouchPoint @0x87af8 when stuExistActCode
            // @0x8fdd8 is nonzero OR MainFrame_isTouchState @0x6e198 is
            // nonzero (touch-phone flag && pending signed X >= 0). A touch
            // whose stuOnEvent act latched -1 still dispatches while a valid
            // point is pending: checkTouchPoint tests EventMgr_isNtPopup
            // @0x87b48/0x87c04 before the act switch.
            const coords = leaf.touchCoords;
            const act = leaf.touchAct ?? -1;
            const pendingTap = typeof rop3QuickMenuPendingTap !== 'undefined' ? rop3QuickMenuPendingTap : null;
            leaf.touchCoords = null;
            leaf.touchAct = -1;
            if (typeof rop3QuickMenuPendingTap !== 'undefined') rop3QuickMenuPendingTap = null;
            if (act !== -1 || (coords && coords.x >= 0)) {
              const lx = coords?.x ?? pendingTap?.lx ?? 0;
              const ly = coords?.y ?? pendingTap?.ly ?? 0;
              const out = rop3LeafTap(lx, ly, act);
              canvas.dataset.rop3SoftkeyTap = `${lx},${ly}:shell:${out}`;
            } else if (pendingTap) {
              const out = rop3LeafTap(pendingTap.lx, pendingTap.ly);
              canvas.dataset.rop3SoftkeyTap = `${pendingTap.lx},${pendingTap.ly}:shell:${out}`;
            }
          }
        })
        .catch((error) => { canvas.dataset.rop3MenuError = String(error?.message ?? error); })
        .finally(() => { rop3QmBusy = false; if (typeof rop3OwnerPaintDone === 'function') rop3OwnerPaintDone(); }));
    }
    function rop3QmClose(via) {
      if (rop3Shell.leaf) {
        rop3Shell.leaf.touchCoords = null;
        rop3Shell.leaf.touchAct = -1;
      }
      if (typeof rop3QuickMenuPendingTap !== 'undefined') rop3QuickMenuPendingTap = null;
      const out = rop3CloseLeaf(via);
      rop3GameFrameSetElement(); // QuickMenu_Close -> GameFrame_SetElementFunc @0x503a8
      void rop3RenderRoomWithBand({ advance: false }).catch((error) => { canvas.dataset.rop3HostError = String(error?.message ?? error); });
      return out;
    }
    function rop3QmExec(calls, via) {
      const d = canvas.dataset;
      const leaf = rop3Shell.leaf;
      const q = leaf?.qm;
      if (!q) return 'none';
      const g = rop3.session.game;
      let out = `qm:${via}`;
      let used = false;
      for (const c of calls) {
        const [name, a, b] = c;
        if (name === 'MainFrame_KeyPressed') return rop3QmKeyNative(a, `${via}>key:${a}`);
        if (name === 'Cursor_changeItem') {
          if (used || a < 0) continue; // changeItemOccurEvt + QuickMenu_Close both call it
          used = true;
          try {
            rop3.session.confirmItemUseSlot(b);
            d.rop3LeafExtra = `use:${b}:type:${a}:armed:cursor1`;
          } catch (error) { d.rop3MenuKey = `leaf:item:refuse:use:${String(error?.message ?? error).slice(0, 160)}`; }
        } else if (name === 'Cursor_changeHandCursor') {
          // [P3-C11/QM-004] @0x361ac: initUseChar + ITEM:=-1 + TYPE:=0 (NOT the KeyProc '1' rotation).
          if (rop3GameStarted) { try { rop3ChangeHandCursor(); } catch { /* geometry pending */ } }
        } else if (name === 'GameData_initUseChar') {
          // [P3-C11/PC-04] bag-OK-empty @0x89a20: actor := hero only; the
          // Cursor_setCursorMot(0,0,0) + Cursor_setItemCursor(-1,0) traces follow.
          if (rop3GameStarted) { try { rop3.session.initUseChar(); } catch { /* seam best-effort */ } }
        } else if (name === 'Cursor_setCursorMot') {
          // [SB-04 mfix A-04] @0x34e20 full reset (TYPE@[+0x12] @0x34e40 +
          // DIR@[+0x14] @0x34e4c + MOT@[+0x13] @0x34e64 + sprFrame[bank]:=0
          // @0x34e68) through the VM seam, not a TYPE-only poke; the trace
          // shape is ['Cursor_setCursorMot', 0, 0, 0] (@0x89a24-0x89a30).
          if (rop3GameStarted && a === 0) { try { rop3.session.setCursorMot(0, 0, 0); } catch { /* seam best-effort */ } }
        } else if (name === 'GameData_setUseChar') {
          try {
            const r = rop3.session.confirmItemTransfer(a);
            d.rop3LeafExtra = r.transferred ? `passed:${g.useData?.[0]}->char${a}:m2` : `transfer-notice:${r.notice}`;
          } catch (error) { d.rop3MenuKey = `leaf:item:refuse:transfer:${String(error?.message ?? error).slice(0, 160)}`; }
        } else if (name === 'Item_processItemDisAsm') {
          // Item_processItemDisAsm @0x69dd4 (slot b): success -> the bag result
          // + item popup (QuickMenu_MergeDisasmSuc @0x87d94) and the room;
          // the negative-item sink -> setState(5, 0) @0x69e6c.
          const type = q.bag[b];
          const dis = rop3ItemData?.itemById.get(type)?.disAsm;
          const row = Number.isInteger(dis) && dis >= 0 ? rop3ItemData.disasmById.get(dis) : null;
          let ok = false;
          let selection = -1;
          try {
            const r = row ? rop3.session.confirmItemDisassemble(b, { id: row.id, parentItem: type, outputs: [...row.outputs] }, { policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() }) : null;
            ok = !!r?.disassembled;
            if (ok) selection = r.selection;
            d.rop3LeafExtra = ok ? `disassembled:${type}->${r.outputs.join('+')}:m1` : `disasm-notice:${r?.notice ?? 5}`;
          } catch (error) { d.rop3MenuKey = `leaf:item:refuse:disasm:${String(error?.message ?? error).slice(0, 160)}`; }
          if (ok) { rop3QmMergeDisasmSuc(q, selection); return 'qm:disasm:notice'; }
          rop3QmSetState(q, 5, 0, rop3QmCtx(q));
        } else if (name === 'Item_processItemMerge') {
          // Item_processItemMerge @0x69e7c: no recipe -> setState(4, 0) @0x69edc.
          const heldType = q.bag[q.held6];
          const mix = rop3ItemData?.itemById.get(heldType)?.mix;
          const rows = Array.isArray(mix) ? mix.map((rid) => {
            const r = Number.isInteger(rid) && rid >= 0 ? rop3ItemData.recipeById.get(rid) : null;
            return r ? { in0: r.in0, in1: r.in1, results: [r.result0, r.result1] } : null;
          }) : null;
          let ok = false;
          let selection = -1;
          try {
            const r = rows ? rop3.session.confirmItemMerge(q.held6, q.cur0, rows) : null;
            ok = !!r?.merged;
            if (ok) selection = r.selection;
            d.rop3LeafExtra = ok ? `merged:${r.held}+${r.partner}->${r.result}:m0` : `pair-mismatch:${q.held6}+${q.cur0}`;
          } catch (error) { d.rop3MenuKey = `leaf:item:refuse:merge:${String(error?.message ?? error).slice(0, 160)}`; }
          if (ok) { rop3QmMergeDisasmSuc(q, selection, { resetFrame: true }); return 'qm:merge:notice'; }
          rop3QmSetState(q, 4, 0, rop3QmCtx(q));
        } else if (name === '_isItemEventOccur') {
          rop3ItemEventOccur = a !== 0;
          d.rop3ItemEventOccur = String(a);
        } else if (name === 'Cursor_setItemCursor') {
          try { rop3.session.setItemCursor(a, b); } catch { /* VM seam best-effort */ }
        } else if (name === 'GameFrame_SetElementFunc') {
          return rop3QmClose(`qm:${via}`);
        }
        // Item_setMergedItem / Item_setQuickSelectItemIndex / Item_InitTemp /
        // Cursor_setShow / timer pauses /
        // EventMgr_closeEvtPopup / Item_checkGetItemList / Cursor_setItemCursor /
        // Cursor_setCursorMot / Item_setUseItemMode / GameData_setMissionSwitch:
        // ride the drivers above (named, no separate port cell).
        out = `qm:${via}`;
      }
      leaf.cursor = q.sel;
      d.rop3QmState = String(q.state);
      d.rop3LeafExtra = d.rop3LeafExtra && /^(use|passed|merged|disassembled|disasm-notice|pair-mismatch|transfer-notice)/.test(d.rop3LeafExtra)
        ? d.rop3LeafExtra : `cursor:${q.sel}:bag:${rop3QmCount(q)}:state:${q.state}`;
      d.rop3MenuKey = `leaf:item:${via}`;
      return out;
    }
    /** QuickMenu_MergeDisasmSuc @0x87d94: the driver already selected the
     *  first result slot and ran changeUseItem before opening the notice.
     *  Mirror that selection (including -1), then raise the event flag. */
    function rop3QmMergeDisasmSuc(q, selection, { resetFrame = false } = {}) {
      const g = rop3.session.game;
      const bag = Array.isArray(g.itemSlots) ? g.itemSlots : [];
      for (let i = 0; i < 16; i += 1) q.bag[i] = Number.isInteger(bag[i]) ? bag[i] : -1;
      q.sel = selection;
      if (resetFrame) {
        // Item_processItemMerge success tail @0x69fd0 bl QuickMenu_initFrame
        // @0x87e64 -> MainFrame_InitFrame @0x6e4c4: merge success resets the
        // global MainFrame word and re-arms the init latch (@0x87e80).
        // Item_processItemDisAsm @0x69e3c calls MergeDisasmSuc WITHOUT it.
        rop3.session.mainFrameReset();
        q.frame = 0;
        q.init8 = 1;
      }
      rop3Shell.leaf.cursor = selection;
      rop3ItemEventOccur = true;
      canvas.dataset.rop3ItemEventOccur = '1';
    }
    function rop3QmKeyNative(key, via) {
      const leaf = rop3Shell.leaf;
      const q = leaf?.kind === 'item' ? leaf.qm : null;
      if (!q) return 'none';
      const prevState = q.state;
      const out = rop3QmExec(rop3QmKey(q, key, rop3QmCtx(q)), via);
      // stuSetPage @0x90154: state change clears stu action and touch point (@0x8fe3c, @0x6e298)
      if (leaf && q.state !== prevState) {
        leaf.touchCoords = null;
        leaf.touchAct = -1;
      }
      return out;
    }
    const ROP3_QM_NATIVE_KEY = Object.freeze({
      up: -1, down: -2, left: -3, right: -4, OK: -5, CLR: -16,
      0: 0x30, 1: 0x31, 2: 0x32, 3: 0x33, 4: 0x34, 5: 0x35, 6: 0x36, 7: 0x37, 8: 0x38, 9: 0x39,
      '*': 0x2a, '#': 0x23,
    });
    // ---- HUD notebook leaves (MissionMenu / MiniMap, src/packs/rop3/render/notebook.js) ----
    const ROP3_NB_NATIVE_KEY = Object.freeze({ up: -1, down: -2, left: -3, right: -4, OK: -5, CLR: -16, 0: 0x30, 1: 0x31, 2: 0x32, 3: 0x33, 4: 0x34, 5: 0x35, 6: 0x36, 7: 0x37, 8: 0x38, 9: 0x39, '*': 0x2a, '#': 0x23 });
    function rop3MissionSync(leaf) {
      const d = canvas.dataset;
      const g = rop3.session.game;
      const cur = leaf.nb.mm.cur;
      leaf.cursor = cur;
      d.rop3LeafTitle = rop3ShellCatalog(getMissionTitle, cur) ?? d.rop3LeafTitle;
      d.rop3LeafExtra = `cursor:${cur}:bit:${rop3SafeSwitch(() => getSwitchMissionRop3(g, cur))}`;
    }
    /** MissionMenu_KeyPressed @0x86fac / MiniMap_KeyPressed @0x86ccc. */
    function rop3NotebookKeyNative(key, via) {
      const leaf = rop3Shell.leaf;
      const d = canvas.dataset;
      if (!leaf?.nb) return 'none';
      const paperMoving = isMovingPaperMot(leaf.paper?.paperMot ?? -1);
      const out = leaf.kind === 'mission'
        ? nbMissionKey(leaf.nb, key, { inGame: true, paperMoving })
        : nbMiniMapKey(key, { shown: leaf.nb.shown, paperMoving });
      d.rop3MenuKey = `leaf:${leaf.kind}:${via}:${out}`;
      if (out === 'close') return rop3CloseLeaf(`key:${key}`); // GameFrame_SetElementFunc
      if (out === 'move') rop3MissionSync(leaf);
      return out;
    }
    function rop3NotebookTextOf(tok) {
      return rop3NotebookText(tok, {
        cat: rop3Catalogs, fns: rop3CatNs,
        bankText: (bank, id) => rop3ShellText(rop3CatNs.ROP3_TEXT_BANKS[bank], id),
      });
    }
    let rop3NotebookBusy = false;
    let rop3NotebookPendingTap = null;
    function rop3DeferNbTap(lx, ly) {
      const leaf = rop3Shell?.leaf;
      if (leaf?.kind === 'mission' && leaf.nb && typeof rop3ShellPendingTap !== 'undefined') {
        const act = typeof rop3BankAct === 'function' ? rop3BankAct('td/T_D_IG', leaf.nb.tdPage, lx, ly) : -1;
        rop3ShellPendingTap = act !== -1 ? { menu: rop3Shell.menu, leaf, gen: leaf.touchGen ?? 0, act, lx, ly } : null;
      } else if (typeof rop3NotebookPendingTap !== 'undefined') {
        rop3NotebookPendingTap = { lx, ly };
      }
      canvas.dataset.rop3MenuTap = `shell:queued:${lx},${ly}`;
      return 'queued';
    }
    /** MissionMenu_Render / MiniMap_Render: one native frame per 50 ms slice
     *  while a HUD-opened notebook leaf owns the element. */
    function rop3NotebookSlice(elapsedMs = rop3FramePeriodMs) {
      const leaf = rop3Shell.leaf;
      if (!leaf?.nb || rop3Shell.menu || rop3NotebookBusy || !rop3GameStarted || rop3Mini) return;
      if (leaf.kind !== 'mission' && leaf.kind !== 'minimap') return;
      const g = rop3.session.game;
      const paintGen = leaf.touchGen ?? 0;
      let describe;
      if (leaf.kind === 'mission') {
        describe = ({ onPaper, paperMot, maxFrame, lcd }) => describeRoP3MissionNative({
          st: leaf.nb, inGame: true, paperMot, onPaper, maxFrame, lcd,
          getSwitch: (i) => rop3SafeSwitch(() => getSwitchMissionRop3(g, i)) ?? 0,
        });
      } else {
        const nb = leaf.nb;
        describe = ({ onPaper, paperMot, lcd }) => describeRoP3MiniMapNative({
          on: g.isMiniMapOn === 1, idx: nb.idx, paperMot, onPaper, floor: nb.floor, mot: nb.mot, goal: nb.goal, lcd,
        });
      }
      rop3NotebookBusy = true;
      if (typeof rop3OwnerPaintStart === 'function') rop3OwnerPaintStart();
      const isFirst = leaf.firstPaint === true;
      leaf.firstPaint = false;
      const trackNbPaint = typeof rop3TrackActivePaint === 'function' ? rop3TrackActivePaint : (p) => p;
      trackNbPaint(rop3.paintNotebookHud({
        describe, paper: leaf.paper, text: rop3NotebookTextOf, cat: rop3Catalogs,
        elapsedMs: isFirst ? 0 : elapsedMs,
        stepMainFrame: !isFirst,
        popupText: () => (leaf.nb.popup ? rop3ShellText(rop3CatNs.ROP3_TEXT_BANKS[leaf.nb.popup.bank], leaf.nb.popup.id) ?? '' : ''),
        // [P3-C31] MiniMap_loadRes @0x86d54 runs only on the shown arm; on the popup
        // arm both holders stay released (Minimap_freeRes @0x86c8c at the last close)
        // and Gbm_DrawGbmImg/SP_drawSprite draw nothing.
        floor: leaf.kind === 'minimap' && leaf.nb.resLoaded ? leaf.nb.floor : null,
        released: leaf.kind === 'minimap' && !leaf.nb.resLoaded ? ROP3_MINIMAP_RES_HOLDERS : null,
        // [P3-S21-V03] MainFrame_Render @0x6e654 dispatches the CURRENT
        // nBASE_Render; MiniMap_KeyPressed @0x86ccc (0x35/-5/-16 with
        // _isMipimapOn == 0) frees the notice and GameFrame_SetElementFunc
        // @0x503a8 installs GameFrame_Render (@0x5040c/@0x5042c). A closed
        // notice must never resume painting when its first art load lands.
        isCurrent: () => rop3Shell.leaf === leaf && leaf.nb != null,
      })
        .then((r) => {
          if (r?.retired === true) return;
          if (rop3Shell.leaf === leaf) {
            canvas.dataset.rop3LeafPaint = `${leaf.kind}:${leaf.paper.paperMot}:${r.calls.length}`;
            // S12-V04: MissionMenu_Render @0x8784c consumes the stored act
            // after drawing when settled to 17 (0x878f0-0x87904 -> 0x866d4).
            // The stored act belongs to one touch-page generation (stuSetPage @0x90154 ->
            // MainFrame_initTouchPoint @0x6e1d8 -> stuInitActCode): an owner/page change
            // drops it, and an in-flight paint of an older page cannot consume the new act.
            if (typeof rop3ShellPendingTap !== 'undefined' && rop3ShellPendingTap) {
              const curGen = leaf.touchGen ?? 0;
              if (rop3ShellPendingTap.leaf !== leaf || (rop3ShellPendingTap.gen ?? 0) !== curGen) {
                rop3ShellPendingTap = null;
              } else if (paintGen !== curGen) {
                // in-flight paint of an older page: the act stays stored for the next render
              } else {
                const tap = rop3ShellPendingTap;
                rop3ShellPendingTap = null;
                const out = rop3LeafTap(tap.lx, tap.ly, tap.act);
                canvas.dataset.rop3SoftkeyTap = `${tap.lx},${tap.ly}:shell:${out}`;
                if (out === 'paper-moving' && rop3Shell.leaf === leaf) {
                  rop3ShellPendingTap = tap; // the act stays stored
                }
              }
            } else if (typeof rop3NotebookPendingTap !== 'undefined' && rop3NotebookPendingTap) {
              const tap = rop3NotebookPendingTap;
              if (leaf.kind === 'mission') {
                if (leaf.paper?.paperMot === 0x11) {
                  rop3NotebookPendingTap = null;
                  rop3LeafTap(tap.lx, tap.ly);
                }
              } else if (leaf.kind === 'minimap') {
                rop3NotebookPendingTap = null;
                rop3LeafTap(tap.lx, tap.ly);
              }
            }
          }
        })
        .catch((error) => { canvas.dataset.rop3HostError = String(error?.message ?? error); })
        .finally(() => { rop3NotebookBusy = false; if (typeof rop3OwnerPaintDone === 'function') rop3OwnerPaintDone(); }));
    }
    // ---- in-game notebook leaves inside the GameMenu frame ----
    function rop3NbKwCtx() {
      const g = rop3.session.game;
      return {
        getSwitchKeyword: (id) => rop3SafeSwitch(() => getSwitchKeywordRop3(g, id)) ?? 0,
        categoryOf: (id) => { try { return rop3Catalogs ? rop3CatNs.getKeywordCategory(rop3Catalogs, id) : -1; } catch { return -1; } },
      };
    }
    function rop3NbNotShow(ch) { return nbIsNotShowHeroChar(ch, rop3.session.game?.showCharBytes ?? []); }
    function rop3NbCharSprite(ch) {
      const sw10 = rop3SafeSwitch(() => getSwitchCharRop3(rop3.session.game, 10)) ?? 0;
      return nbCharSpriteIds(ch, { sw10: (sw10 & 0xff) !== 0, inGame: true, notShow: rop3NbNotShow });
    }
    function rop3NbProfile(id) { return rop3SafeSwitch(() => getSwitchProfileRop3(rop3.session.game, id)) ?? 0; }
    /** MenuFrame_initPageText's HF_GetLineCount (catalog strings: the native
     *  byte walk incl. the byte past the string, rop3NativeWrap). */
    function rop3NbLineCount(tok, w) {
      const raw = rop3Catalogs ? rop3CatalogTextBytes(rop3Catalogs, tok) : null;
      return raw ? rop3NativeWrap(raw, w, { policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() }).pageLineCount : rope3LineCount(rop3NotebookTextOf(tok) ?? '', w);
    }
    const rop3NbTextWidth = (tok) => rop3HfGetWidth(rop3NotebookTextOf(tok) ?? '');
    const rop3NbTextLen = (tok) => rop3TextByteLen(rop3NotebookTextOf(tok) ?? '');
    /** The leaf plan boot.paintGameMenuFrame paints after drawDefaultBg. */
    function rop3NbLeafPlan(leaf) {
      const nb = leaf.nb;
      const g = rop3.session.game;
      const charCh = nb.char ? nb.char.ids[nb.char.mm.cur] ?? 0 : 0;
      const common = { kind: 'nb', text: rop3NotebookTextOf, cat: rop3Catalogs };
      const getSwitchChar = (ch) => rop3SafeSwitch(() => getSwitchCharRop3(g, ch)) ?? 0;
      if (nb.view === 'char') {
        return { ...common, charSprite: nb.char.ids.length ? rop3NbCharSprite(charCh) : null,
          describe: ({ paperMot, maxFrame, lcd }) => describeRoP3CharMenuNative({ st: nb.char, inGame: true, paperMot, getSwitchChar, notShow: rop3NbNotShow, maxFrame, lcd }) };
      }
      if (nb.view === 'charinfo') {
        return { ...common, charSprite: rop3NbCharSprite(charCh),
          describe: ({ paperMot, maxFrame, lcd }) => describeRoP3CharInfoNative({
            st: nb.info, inGame: true, paperMot, charCh, getSwitchChar, getSwitchProfile: rop3NbProfile, notShow: rop3NbNotShow,
            info: (ch) => {
              try { return { sex: rop3CatNs.getCharSex(rop3Catalogs, ch), age: rop3CatNs.getCharAge(rop3Catalogs, ch), height: rop3CatNs.getCharHeight(rop3Catalogs, ch) }; } catch { return { sex: 0, age: 0, height: 0 }; }
            },
            textWidth: rop3NbTextWidth, textOf: rop3NotebookTextOf, maxFrame, lcd,
          }) };
      }
      if (nb.view === 'chardsc') {
        return { ...common, describe: ({ paperMot, lcd }) => describeRoP3CharDscNative({ info: nb.info, dsc: nb.dsc, inGame: true, paperMot, textWidth: rop3NbTextWidth, lcd }) };
      }
      if (nb.view === 'keyword') {
        const kc = rop3NbKwCtx();
        return { ...common, describe: ({ paperMot, maxFrame, lcd }) => describeRoP3KeywordNative({
          st: nb.kw, inGame: true, paperMot, lcd, policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))(), getSwitchKeyword: kc.getSwitchKeyword,
          roomOf: (id) => { try { return rop3CatNs.getKeywordRoomIdx(rop3Catalogs, id); } catch { return -1; } },
          charOf: (id) => { try { return rop3CatNs.getKeywordGetChar(rop3Catalogs, id); } catch { return 0; } },
          // [P3-C31] KeywordMenu_drawIcon @0x6bba8 / drawBg @0x6c3b8: ldrsb [_iMiniMapIdx]
          miniMapIdx: rop3MiniMapIdxS8(g), textWidth: rop3NbTextWidth, textOf: rop3NotebookTextOf, textLen: rop3NbTextLen, maxFrame,
        }) };
      }
      if (nb.view === 'keyworddsc') {
        const kc = rop3NbKwCtx();
        return { ...common, closeUp: nb.imgShown ? nb.kdsc.img : null,
          describe: ({ paperMot, maxFrame, lcd }) => describeRoP3KeywordDscNative({
            kw: nb.kw, dsc: nb.kdsc, inGame: true, paperMot, imgShown: nb.imgShown, getSwitchKeyword: kc.getSwitchKeyword,
            textWidth: rop3NbTextWidth, textLen: rop3NbTextLen, maxFrame, lcd,
          }) };
      }
      if (nb.view === 'timeline') {
        nb.tl.policy = (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))();
        const data = Array.isArray(g.timelineBytes) ? g.timelineBytes : [];
        return { ...common, describe: ({ paperMot, maxFrame, lcd }) => describeRoP3TimeLineNative({
          // ORIGINAL-BUG P3-S12-R2-02: native guest memory has _iGmUiFrm @0xbcd4c (offset 132) and _iGmPaperSprMot @0xbcd4d (offset 133) adjacent to _iTimeLData (132 bytes)
          st: nb.tl, paperMot, policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))(), data: Array.from({ length: 134 }, (_, i) => (i === 133 ? paperMot : i === 132 ? 0 : (data[i] ?? 0xff))),
          charOn: (ch) => { const i = (ch & 0xff) <= 9 ? ROP3_SHOW_CHAR_IDX[ch & 0xff] : -1; return i === -1 ? 0 : (g.timelineCharBytes?.[i] ?? 0) & 0xff; },
          textLen: rop3NbTextLen, maxFrame, lcd,
        }) };
      }
      return null;
    }
    /** The view transitions the leaves' OnMsgOpen arms make (paper + gmUiState + CMEff). */
    function rop3NbSetView(leaf, view) {
      const nb = leaf.nb;
      const menu = rop3Shell.menu;
      const paper = menu?.paper;
      const g = rop3.session.game;
      const pm = paper?.paperMot;
      // S12-V03: Every notebook view switch is an OnMsgOpen (CharInfoMenu_OnMsgOpen @0x329c4,
      // CharMenu_OnMsgOpen @0x34064, KeywordMenu_OnMsgOpen @0x6c94c, etc.) that sets a new
      // touch page via stuSetPage @0x9017c -> MainFrame_initTouchPoint @0x6e2bc -> stuInitActCode @0x6e228.
      // Increment touchGen and invalidate rop3ShellPendingTap so a pending tap from the previous view is discarded.
      if (leaf) leaf.touchGen = (leaf.touchGen ?? 0) + 1;
      if (typeof rop3ShellPendingTap !== 'undefined') rop3ShellPendingTap = null;
      if (view === 'charinfo') { // CharInfoMenu_OnMsgOpen(1, cur) @0x329c4
        nb.info = nbCharInfoOpen({ ch: nb.char.ids[nb.char.mm.cur] ?? 0, getSwitchProfile: rop3NbProfile });
        nb.info.cm = nb.char.cm;
        nbChangeCmEff(nb.info.cm, 0, 7);
        if (menu) { menu.ui.changeGmUiState(7); menu.uiFrom = 7; }
        paper?.changePaperState(pm === 8 ? 3 : 1);
      } else if (view === 'charinfo-back') { // CharInfoMenu_OnMsgOpen(0) from CharDscMenu
        view = 'charinfo';
        nbChangeCmEff(nb.info.cm, 0, 7);
        paper?.changePaperState(pm === 8 ? 3 : 1);
      } else if (view === 'char') { // CharMenu_OnMsgOpen(0) @0x34064
        paper?.changePaperState(pm === 7 ? 4 : 0);
        if (menu) { menu.ui.changeGmUiState(9); menu.uiFrom = 9; }
        nbChangeCmEff(nb.char.cm, 0, 5);
        // @0x34148: stuSetPage(3) then attach 4/5 from the cursor; keyboard
        // moves never re-run this (the stale touch page is reproduced).
        // ORIGINAL-BUG P3-S12-06: native keyboard paging leaves the attached 4/5 touch page stale (only OnMsgOpen / the touch paging arms move it)
        nb.charTouchPage = nb.char.mm.cur >= nb.char.mm.perPage ? 5 : 4;
      } else if (view === 'chardsc') { // CharDscMenu_OnMsgOpen @0x320e4
        nb.dsc = rop3NbCharDsc(nb);
        paper?.changePaperState(2);
      } else if (view === 'keyworddsc') { // KeywordDscMenu_OnMsgOpen @0x6b6d8
        nb.kdsc = rop3NbKwDsc(nb, null);
        nbChangeCmEff(nb.kw.cm, 0, 7);
        nb.imgShown = false;
        nb.kdscTouchPage = 0xa;
        paper?.changePaperState(0xa);
        if (menu) { menu.ui.changeGmUiState(7); menu.uiFrom = 7; }
      } else if (view === 'keyword') { // KeywordMenu_OnMsgOpen(0) @0x6c94c
        paper?.changePaperState(pm === 0xe ? 0xb : 9);
        if (menu) { menu.ui.changeGmUiState(9); menu.uiFrom = 9; }
        nbChangeCmEff(nb.kw.cm, 0, 9);
        nbChangeCmEff(nb.kw.cm, 1, 7);
        // KeywordMenu_OnMsgOpen @0x6ca38: stuSetPage(8) (stuClear @0x8fe3c +
        // stuAttachPage @0x9002c) then stuAttachPage(9) — BOTH pages installed.
        nb.kwTouchPages = [8, 9];
      }
      nb.view = view;
      canvas.dataset.rop3LeafView = view;
      void g;
    }
    function rop3NbCharDsc(nb) {
      const g = rop3.session.game;
      const d = nbCharDscSelect({ info: nb.info, idx: nb.info.mm.cur, inGame: true, lineCount: rop3NbLineCount, scrollMode: rop3OptionCells()[7] === 1 ? 1 : 0, lcd: { W: 240, H: 400, CX: 120, CY: 200 }, getSwitchProfile: rop3NbProfile });
      if (d.read !== null && d.read <= 0x63) { try { setSwitchProfileRop3(g, d.read, 3); } catch { /* bank absent */ } } // setSwitchProfileRead @0x4cd1c
      return d;
    }
    function rop3NbKwDsc(nb, prevPt) {
      const g = rop3.session.game;
      const kc = rop3NbKwCtx();
      const d = nbKeywordDscSelect({
        kw: nb.kw, idx: nb.kw.mm.cur, inGame: true, getSwitchKeyword: kc.getSwitchKeyword, lineCount: rop3NbLineCount,
        imgOf: (id) => { try { return rop3CatNs.getKeywordImgIdx(rop3Catalogs, id); } catch { return -1; } },
        scrollMode: rop3OptionCells()[7] === 1 ? 1 : 0, lcd: { W: 240, H: 400, CX: 120, CY: 200 }, prevPt,
      });
      if (d.read !== null) { try { setSwitchKeywordRop3(g, d.read, 3); } catch { /* bank absent */ } } // setSwitchKeywordRead @0x4cda0
      return d;
    }
    /** Dataset mirror of the active notebook view (title = the cursor's
     *  catalog name/subject, extra = cursor + list facts). */
    function rop3NbPublish(leaf) {
      const nb = leaf?.nb;
      if (!nb) return;
      const d = canvas.dataset;
      const g = rop3.session.game;
      let title = null;
      let extra = null;
      if (nb.view === 'char' || nb.view === 'charinfo' || nb.view === 'chardsc') {
        const cur = nb.char.mm.cur;
        const ch = nb.char.ids[cur];
        title = ch !== undefined ? rop3ShellCatalog(getCharName, ch) : null;
        extra = `cursor:${cur}:char:${ch ?? -1}:total:${nb.char.ids.length}:view:${nb.view}`;
        if (nb.view !== 'char' && nb.info) extra += `:info:${nb.info.mm.cur}:profile:${nb.info.ids[nb.info.mm.cur] ?? -1}`;
      } else if (nb.view === 'keyword' || nb.view === 'keyworddsc') {
        const cur = nb.kw.mm.cur;
        const id = nb.kw.ids[cur];
        const sw = id !== undefined ? rop3SafeSwitch(() => getSwitchKeywordRop3(g, id)) : null;
        title = sw !== null && sw >= 2 ? rop3ShellCatalog(getKeywordSubect, id) : null;
        extra = `cursor:${cur}:id:${id ?? -1}:bit:${sw}:total:${nb.kw.ids.length}:cat:${nb.kw.cat}:view:${nb.view}`;
      } else if (nb.view === 'timeline') {
        const t = nb.tl;
        const v = (g.timelineBytes?.[t.charMenu.cur * 33 + t.timeMenu.cur] ?? 0xff) & 0xff;
        title = v !== 0xff ? rop3ShellCatalog(getTimeLineDsc, v) : null;
        extra = `dsc:${v === 0xff ? -1 : v}:char:${t.charMenu.cur}:time:${t.timeMenu.cur}`;
      }
      if (title !== null) d.rop3LeafTitle = title; else delete d.rop3LeafTitle;
      d.rop3LeafExtra = extra;
      d.rop3LeafView = nb.view;
    }
    /** The native KeyPressed of the active notebook view. */
    /** KeywordMenu / TimeLine key latch (_iKeyCode + _lMouseCTime): set by a
     *  keyboard press, cleared by the physical release (KeyReleased
     *  @0x6b7ec / @0x53f2c) or a native drop; while set every other key —
     *  browser auto-repeat included — is refused like KeyPressed does. */
    let rop3NbHold = null;
    /** One native KeyProc frame over the shared _iKeyCode: the CURRENT
     *  notebook owner consumes the latch, not the view that admitted it
     *  (KeywordMenu_freeRes @0x6aacc leaves it set; TimeLine_KeyProc reads the
     *  same global at 0x59f80). Char* owners install MainFrame_NullKey and have
     *  no KeyProc arm, so the latch survives them. */
    function rop3NbHoldStep(nowMs) {
      const hold = rop3NbHold;
      const leaf = rop3Shell?.leaf;
      const nb = leaf?.nb;
      if (!hold) return;
      if (!nb) { rop3NbHold = null; return; }
      // ORIGINAL-BUG P3-S12-R2-09: Changing notebook tabs does not clear the shared native
      // _iKeyCode latch (KeywordMenu_freeRes @0x6aacc only clears _isInKeyReleasedMenu, and
      // KeywordMenu_OnMsgOpen @0x6c94c never resets _iKeyCode). Retain hold across tab views.
      if (nb.view !== 'keyword' && nb.view !== 'timeline') return;
      const k = hold.key;
      if (nb.view === 'keyword') {
        const repeat = k === -1 || k === -2 || k === -3 || k === -4
          || k === 0x32 || k === 0x34 || k === 0x36 || k === 0x38;
        if (repeat) {
          // KeywordMenu_KeyProc @0x6cfb0: wait for the shared stamp > 0x1f4 ms,
          // then pressUDLRKey(key, 1); repeated direction keeps the latch.
          const latch = nbKeywordHoldFrame(nb.kw, hold, nowMs);
          rop3NbHold = latch ? hold : null;
        } else {
          rop3NbHold = null;
          if (k === -16) {
            if (typeof rop3CloseLeaf === 'function') rop3CloseLeaf('key:-16');
          } else if ((k === -5 || k === 0x35) && nb.kw.mm.count > 0) {
            if (typeof rop3NbSetView === 'function') rop3NbSetView(leaf, 'keyworddsc');
          } else if (k === 0x31 || k === 0x33) {
            if (typeof rop3LeafLeftRight === 'function') rop3LeafLeftRight(k === 0x31);
          }
          // KeywordMenu_KeyProc @0x6cf88 clears every other code.
        }
      } else if (k === -3 || k === -4 || k === 0x34 || k === 0x36) {
        // TimeLine_KeyProc @0x59fc4/0x5a138: charSetCurPage runs on this frame
        // and the key is cleared at 0x5a0e0, regardless of the 500 ms stamp.
        rop3NbHold = null;
        nbTimeLineKey(nb.tl, k, { paperMoving: false, policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() });
      } else if (k === -1 || k === -2 || k === 0x32 || k === 0x38) {
        // TimeLine_KeyProc @0x5a0f4 repeats only after the shared stamp > 500 ms.
        const latch = nbTimeLineHoldFrame(nb.tl, hold, nowMs);
        rop3NbHold = latch ? hold : null;
      } else {
        rop3NbHold = null;
        if (k === -16) {
          // @0x5a168: _isTimeQuick == 0 -> DetailMenu_Close @0x5a188; quick
          // sheets tail into GameFrame_SetElementFunc + TimeLine_ReleaseRes.
          if (!rop3Shell.menu && !nb.tl.quick && typeof rop3DetailMenuClose === 'function') {
            rop3DetailMenuClose('leaf:timeline:close');
          } else if (typeof rop3CloseLeaf === 'function') {
            rop3CloseLeaf('key:-16');
          }
        } else if ((k === 0x31 || k === 0x33) && !nb.tl.quick) {
          // @0x5a0bc: GameMenu_LeftRight (out of game) / the menu tab strip.
          if (!rop3Shell.menu && typeof rop3GameMenuTabSelect === 'function') {
            rop3GameMenuTabSelect(k === 0x33, `timeline:key:${k === 0x33 ? '3' : '1'}`);
          } else if (typeof rop3LeafLeftRight === 'function') {
            rop3LeafLeftRight(k === 0x31);
          }
        } else if (k === 0x39 && nb.tl.quick) {
          if (typeof rop3CloseLeaf === 'function') rop3CloseLeaf('key:0x39');
        }
        // The default arm clears every other code at 0x5a0e0.
      }
      if (typeof rop3NbPublish === 'function') rop3NbPublish(leaf);
    }
    function rop3NbKeyRelease() {
      const hold = rop3NbHold;
      const leaf = typeof rop3Shell !== 'undefined' ? rop3Shell?.leaf : null;
      const nb = leaf?.nb;
      (() => (typeof releaseTimelineDeferredHold === 'function' ? releaseTimelineDeferredHold(nb, leaf, hold) : null))();
      rop3NbHold = null;
      // ORIGINAL-BUG P3-S22-R2-10: TimeLine_KeyReleased @0x53f64 and
      // KeywordMenu_KeyReleased @0x6b824 tail to stuInitActCode @0x8fe18,
      // clearing the shared act slot even when it belongs to another contact;
      // a DOWN queued for this frame's Render is discarded by the release.
      (() => { if (typeof clearNbPendingOnRelease === 'function') clearNbPendingOnRelease(); else if (typeof rop3Shell !== 'undefined' && ['keyword', 'timeline'].includes(rop3Shell?.leaf?.nb?.view) && typeof rop3ShellPendingTap !== 'undefined') rop3ShellPendingTap = null; })();
    }
    function rop3NbKey(key, via) {
      const leaf = rop3Shell.leaf;
      const nb = leaf?.nb;
      const d = canvas.dataset;
      if (!nb) return 'none';
      if (rop3NbHold && (nb.view === 'keyword' || nb.view === 'timeline')) { d.rop3MenuKey = `leaf:${leaf.kind}:${nb.view}:${via}:latched`; return 'latched'; }
      const paperMoving = isMovingPaperMot(rop3Shell.menu?.paper?.paperMot ?? leaf.paper?.paperMot ?? -1);
      let out = 'none';
      if (nb.view === 'char') {
        out = nbCharKey(nb.char, key, { paperMoving });
        (() => (typeof syncRoP3CharTouchPage === 'function' ? syncRoP3CharTouchPage(nb, null, typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null, out) : false))();
        if (out === 'info') rop3NbSetView(leaf, 'charinfo');
      } else if (nb.view === 'charinfo') {
        out = nbCharInfoKey(nb.info, key, { paperMoving });
        if (out === 'back') rop3NbSetView(leaf, 'char');
        if (out === 'dsc') rop3NbSetView(leaf, 'chardsc');
      } else if (nb.view === 'chardsc') {
        out = nbCharDscKey(nb.info, nb.dsc.pt, key, { paperMoving });
        if (out === 'back') rop3NbSetView(leaf, 'charinfo-back');
        if (out === 'leftright') nb.dsc = rop3NbCharDsc(nb); // CharDscMenu_DscLeftRight @0x321ac
      } else if (nb.view === 'keyword') {
        const isDir = key === -1 || key === -2 || key === -3 || key === -4
          || key === 0x32 || key === 0x34 || key === 0x36 || key === 0x38;
        if (isDir) {
          out = nbKeywordKey(nb.kw, key, { paperMoving });
          if (out !== 'swallow') {
            const latch = nbKeywordLatchAfterPress(nb.kw, key, typeof rop3WallNow === 'function' ? rop3WallNow() : performance.now());
            rop3NbHold = latch ? { ...latch, view: 'keyword' } : null;
          }
        } else {
          // S10-08 / S12-06 / S22-09: KeywordMenu_KeyPressed @0x6b958 stores EVERY
          // admitted code (_iKeyCode @0x6b9a0) before its switch. OK/CLR/1/3 are
          // handled by KeywordMenu_KeyProc @0x6cdfc (cancel 0x6cff0, OK 0x6cf6c,
          // tab 0x6d028); unhandled codes are cleared at 0x6cf88.
          if (paperMoving) {
            out = 'swallow';
          } else {
            const action = key === -16 ? 'close'
              : (key === -5 || key === 0x35) ? (nb.kw.mm.count > 0 ? 'dsc' : 'none')
                : (key === 0x31 || key === 0x33) ? (nb.kw.inGame ? 'tab' : 'none') : 'none';
            rop3NbHold = {
              key,
              t0: typeof rop3WallNow === 'function' ? rop3WallNow() : performance.now(),
              view: 'keyword',
              action,
            };
            out = 'queued';
          }
        }
      } else if (nb.view === 'keyworddsc') {
        const kc = rop3NbKwCtx();
        out = nbKeywordDscKey(nb.kw, nb.kdsc, key, { paperMoving, imgShown: nb.imgShown, getSwitchKeyword: kc.getSwitchKeyword });
        (() => (typeof syncRoP3KdscTouchPage === 'function' ? syncRoP3KdscTouchPage(nb, null, typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null, out) : false))();
        // ORIGINAL-BUG P3-S12-15: native KeywordDscMenu_KeyPressed never resets the touch page when keyboard CLR or '0' hides the close-up illustration
        if (out === 'imgclose') nb.imgShown = false;
        if (out === 'img') nb.imgShown = true;
        if (out === 'back') rop3NbSetView(leaf, 'keyword');
        if (out === 'leftright') nb.kdsc = rop3NbKwDsc(nb, nb.kdsc.pt); // KeywordDscMenu_DscLeftRight @0x6ae8c
      } else if (nb.view === 'timeline') {
        // ORIGINAL-BUG P3-S06-R2-10: native TimeLine_KeyPressed latches left/right/tab/CLR and executes them only in KeyProc; KeyReleased clears the latch to -9999, discarding short physical presses
        const isUd = key === -1 || key === -2 || key === 0x32 || key === 0x38;
        if (isUd) {
          out = nbTimeLineKey(nb.tl, key, { paperMoving, policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() });
          // S12-01: TimeLine_charSetCurPage and timeSetCurPage move menu cursors;
          // script-owned opening position (TimeLine_setTimeLine @0x522a8) is never
          // overwritten by keyboard or touch navigation.
          // TimeLine_KeyPressed @0x541bc-@0x541f8 latches the live key and
          // mouseCTime for BOTH the keyboard and a touch-injected
          // MainFrame_KeyPressed (checkTouchPoint act 15007): a held touch
          // arrow then repeats through TimeLine_KeyProc @0x59f6c after 500 ms.
          // The pointer/key release clears the latch (TimeLine_KeyReleased).
          if (out !== 'swallow') {
            const latch = nbTimeLineLatchAfterPress(key, typeof rop3WallNow === 'function' ? rop3WallNow() : performance.now(), out);
            if (latch) rop3NbHold = { ...latch, view: 'timeline' };
            else if (rop3NbHold?.view === 'timeline') rop3NbHold = null;
          }
        } else {
          // S12-06: TimeLine_KeyPressed @0x54180 only executes UP/DOWN immediately;
          // 0x541c8 stores EVERY other admitted code (digit 0 included) and
          // TimeLine_KeyProc @0x59f6c consumes or clears it on the next frame.
          out = (function _applyTl() { if (typeof applyTimelineKey === 'function') return applyTimelineKey(nb, leaf, key, paperMoving); if (paperMoving) return 'swallow'; rop3NbHold = { key, t0: typeof rop3WallNow === 'function' ? rop3WallNow() : performance.now(), view: 'timeline' }; return 'queued'; })();
        }
      }
      d.rop3MenuKey = `leaf:${leaf.kind}:${nb.view}:${via}:${out}`;
      rop3NbPublish(leaf);
      if (out === 'close') return rop3CloseLeaf(`key:${key}`); // DetailMenu_Close
      if (out === 'tab') return rop3LeafLeftRight(key === 0x31);
      return out;
    }
    /** The native checkTouchPoint of the active notebook view (T_D_GM pages). */
    function rop3NbTap(lx, ly, storedAct = undefined) {
      const leaf = rop3Shell.leaf;
      const nb = leaf.nb;
      const d = canvas.dataset;
      const pm = rop3Shell.menu?.paper?.paperMot ?? leaf.paper?.paperMot ?? -1;
      const gate = { char: 6, charinfo: 7, chardsc: 8, keyword: 0xd, keyworddsc: 0xe, timeline: 0xd }[nb.view];
      const pages = nb.view === 'char' ? [3, nb.charTouchPage ?? 4] : nb.view === 'charinfo' ? [6] : nb.view === 'chardsc' ? [7]
        : nb.view === 'keyword' ? (nb.kwTouchPages ?? [8, 9]) : nb.view === 'keyworddsc' ? [nb.kdscTouchPage ?? 0xa] : [0xc, 0xd];
      // ORIGINAL-BUG P3-S07-R2-13: Title-side TimeLine retains td/T_D_MM loaded by MainMenu_loadRes
      // ORIGINAL-BUG P3-S12-R2-V01: Out-of-game timeline reached via options key-3 retains
      // td/T_D_MM (MainMenu_loadRes @0x711dc) because GameMenu_select @0x55c68 calls
      // TimeLine_OnMsgOpen @0x54ef4 without GameMenu_loadRes. TimeLine_checkTouchPoint @0x55fa4
      // interprets those actions over pages 12 and 13 of td/T_D_MM.
      const bank = (typeof rop3Host !== 'undefined' && rop3Host?.nbTouchBank?.(nb))
        || ((!rop3GameStarted || (!rop3Shell.menu && !nb.tl?.quick)) ? 'td/T_D_MM' : 'td/T_D_GM');
      let act = (storedAct !== undefined && storedAct !== -1) ? storedAct : -1;
      if (act === -1) {
        for (const pg of pages) { act = rop3BankAct(bank, pg, lx, ly); if (act !== -1) break; }
      }
      if (pm !== gate) {
        // MainFrame_PointPress @0x6e464 -> stuOnEvent @0x6e498 stores hit act independently of paper motion.
        // CharMenu_Render @0x33f34, KeywordMenu_Render, TimeLine_Render return without clearing act while paper moves.
        if (act !== -1) {
          rop3ShellPendingTap = { menu: rop3Shell.menu, leaf, gen: leaf.touchGen ?? 0, act, lx, ly };
          d.rop3MenuKey = `leaf:${leaf.kind}:paper-moving`;
          return 'paper-moving';
        }
        rop3ShellPendingTap = null; // stuOnEvent @0x8fd58..0x8fd74 writes -1 to act slot on miss
        d.rop3MenuKey = `leaf:${leaf.kind}:miss`;
        return 'miss';
      }
      if (act === -1) { d.rop3MenuKey = `leaf:${leaf.kind}:miss`; return 'miss'; }
      const out = ({
        char: () => nbCharTap(nb.char, act),
        charinfo: () => nbCharInfoTap(nb.info, act, true),
        chardsc: () => nbCharDscTap(act, true),
        keyword: () => nbKeywordTap(nb.kw, act, rop3NbKwCtx()),
        keyworddsc: () => nbKeywordDscTap(act, true),
      }[nb.view] ?? (() => nbTimeLineTap(nb.tl, act)))();
      // CharMenu_checkTouchPoint @0x33c0c: ONLY the touch paging arms move the
      // attached page (15012 -> detach 4/attach 5 @0x33de0, 15013 -> detach
      // 5/attach 4 @0x33e18); keyboard navigation leaves it stale.
      if (nb.view === 'char' && out.kind === 'cursor') {
        const prevCharPage = nb.charTouchPage;
        if (act === 15012) nb.charTouchPage = 5;
        else if (act === 15013) nb.charTouchPage = 4;
        if (nb.charTouchPage !== prevCharPage) {
          leaf.touchGen = (leaf.touchGen ?? 0) + 1;
          if (typeof rop3ShellPendingTap !== 'undefined') rop3ShellPendingTap = null;
        }
      }
      d.rop3MenuKey = `leaf:${leaf.kind}:${nb.view}:tap:${act}:${out.kind}`;
      if (out.kind !== 'tab' && out.kind !== 'key') rop3NbPublish(leaf);
      if (out.kind === 'tab') {
        if (!isMovableSelect(out.tab, rop3SelectPopupLive()) || (rop3Shell.menu && out.tab === rop3Shell.menu.tab)) return 'tab-refused'; // GameMenu_isMovableSelect @0x55ab0
        const menu = rop3Shell.menu;
        if (!rop3GameStarted || !menu) {
          d.rop3MenuTab = String(out.tab);
          return rop3PreGameSelectTab(out.tab, `tap:${act}`);
        }
        d.rop3MenuTab = String(out.tab);
        menu.tab = out.tab;
        menu.box.tab = out.tab;
        return rop3OpenTabLeaf(out.tab); // GameMenu_select
      }
      if (out.kind === 'key') {
        if (nb.view === 'keyword' && out.key === -16) return rop3CloseLeaf('tap:keyclear'); // KeywordMenu_KeyClear -> DetailMenu_Close
        const wasDsc = nb.view === 'keyworddsc';
        const r = rop3NbKey(out.key, `tap:${act}`); // MainFrame_KeyPressed
        if (wasDsc) {
          const prevKdscPage = nb.kdscTouchPage;
          // KeywordDscMenu_checkTouchPoint @0x6ab08: the stu page is a touch
          // handler side effect only (@0x6aba4 IG open, @0x6ac60 IG restore).
          if (act === 15007 && nb.imgShown) nb.kdscTouchPage = 0xb;
          else if (act === 15000) {
            if (!nb.imgShown) nb.kdscTouchPage = 0xa; // @0x6ac60: fires AFTER the CLR, so the keyword list inherits 0xa
            // @0x6ac40-@0x6ac60 runs AFTER the -16 arm returned to
            // KeywordMenu: stuSetPage(0xa) is stuClear @0x8fe3c + attach, so
            // the 8/9 set installed by KeywordMenu_OnMsgOpen is GONE and the
            // list keeps only page 0xa (the icon grid dies with page 9).
            (() => (typeof guardKdscAct15000Pages === 'function' ? guardKdscAct15000Pages(nb, typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null) : (nb.kwTouchPages = [0xa])))();
          }
          if (nb.kdscTouchPage !== prevKdscPage) {
            leaf.touchGen = (leaf.touchGen ?? 0) + 1;
            if (typeof rop3ShellPendingTap !== 'undefined') rop3ShellPendingTap = null;
          }
        }
        return r;
      }
      return `${nb.view}:${out.kind}`;
    }
    /** HelpMenu_KeyPressed @0x59444 in game — the ONE arm for keys and for the 15004/15005/15006 taps
     *  (HelpMenu_checkTouchPoint sends them through MainFrame_KeyPressed). Paper moving -> dropped
     *  (@0x5944c-@0x5945c); -16 -> close (@0x595a4-@0x595e4); -3/-4 page (+setText, scroll 0);
     *  -1/-2 MenuFrame_keyPageText @0x77fec (wrapping). [SB-12 hand-off: rop3HelpKey, not a new decode] */
    function rop3SysHelpKeyNative(code, via) {
      const leaf = rop3Shell.leaf;
      const d = canvas.dataset;
      if (!leaf || leaf.kind !== 'sys' || leaf.subLeaf !== 'help') return 'none';
      const h = leaf.help ?? (leaf.help = rop3HelpSetText({ page: 0, scroll: 0, lines: 0 }, 0));
      const paperMot = (rop3Shell.menu?.paper ?? leaf.paper)?.paperMot;
      if (paperMot && isMovingPaperMot(paperMot)) return 'paper-moving';
      if (code === -16) return rop3CloseSysHelp(`leaf:sys:help:${via}`);
      const step = rop3OptionCells()[7] === 1 ? 6 : 2; // MenuFrame_initPageText @0x7824c
      const lines = rop3HelpLines(h.page);
      h.lines = lines;
      h.maxScroll = rop3HelpPageScroll(lines, { step });
      if (h.scroll < 0 || h.scroll > h.maxScroll) h.scroll = Math.max(0, Math.min(h.maxScroll, h.scroll));
      const r = rop3HelpKey(h, code, { lines, step, setText: rop3HelpSetText });
      if (r.kind === 'page') { d.rop3MenuKey = `leaf:sys:help:page:${h.page}`; return `help:page:${h.page}`; }
      if (r.kind === 'scroll') { d.rop3MenuKey = `leaf:sys:help:scroll:${h.scroll}`; return `help:scroll:${h.scroll}`; }
      return 'help:none';
    }
    /** [P3-C50/C51] The Sys sub-leaves own their own td/T_D_GM page — QuitGame_OnMsgOpen @0x52758
     *  stuSetPage(0x18), HelpMenu_OnMsgOpen @0x52d78 stuSetPage(0x17); stuSetPage @0x90154 = stuClear +
     *  attach, so SysMenu's 0x14/0x15 are gone. Their Renders scan only on the settled in-game sheet:
     *  QuitGame_Render @0x56adc / HelpMenu_Render @0x56d80 `_iGmPaperSprMot == 0xe`, then
     *  stuExistActCode -> checkTouchPoint (@0x56c84 / @0x56efc). */
    function rop3SysSubLeafTap(leaf, lx, ly) {
      const d = canvas.dataset;
      const sub = leaf.subLeaf;
      const paperMot = (rop3Shell.menu?.paper ?? leaf.paper)?.paperMot;
      if (paperMot !== 0x0e) { d.rop3MenuKey = `leaf:sys:${sub}:paper-moving`; return 'paper-moving'; }
      const plan = leafPagePlan(sub === 'help' ? 'HelpMenu' : 'QuitGame', { inGame: true });
      // ORIGINAL-BUG P3-S07-R2-13: Title-side Quit retains td/T_D_MM loaded by MainMenu_loadRes
      const bank = (typeof rop3GameStarted === 'boolean' && !rop3GameStarted)
        && !(typeof rop3PatchEnabled === 'function' && rop3PatchEnabled('ROP3-B08', 'rop3SysSubLeafTap', { sub }))
        ? 'td/T_D_MM' : plan.bank;
      const act = rop3BankAct(bank, plan.pages[0], lx, ly);
      if (sub === 'help') {
        // HelpMenu_checkTouchPoint @0x528d0 in game: 15007..15014 page (@0x52968 + setText @0x5296c, same page no-op
        // @0x52964); 15004 -16 (@0x529e8), 15005 -2 (@0x529f4), 15006 -1 (@0x529dc) via MainFrame_KeyPressed.
        const h = leaf.help ?? (leaf.help = rop3HelpSetText({ page: 0, scroll: 0, lines: 0 }, 0));
        const r = rop3HelpTap(act, { page: h.page, inGame: true });
        if (r.kind === 'page') { rop3HelpSetText(h, r.page); d.rop3MenuKey = `leaf:sys:help:page:${r.page}`; return `help:page:${r.page}`; }
        if (r.kind === 'key') return rop3SysHelpKeyNative(r.key, `tap:${act}`);
        d.rop3MenuKey = act === -1 ? 'leaf:sys:help:miss' : `leaf:sys:help:none:${act}`;
        return act === -1 ? 'miss' : 'none';
      }
      const tap = ROP3_QUITGAME_TAP[act];
      if (tap === 'cancel') { rop3CloseSysHelp('leaf:sys:quit:cancel'); return 'quit:cancel'; } // QuitGame_KeyPressed -16 @0x593f8
      if (tap !== 0 && tap !== 1) { d.rop3MenuKey = act === -1 ? 'leaf:sys:quit:miss' : `leaf:sys:quit:none:${act}`; return act === -1 ? 'miss' : 'none'; }
      leaf.yesno ??= createYesNo({ isYesNoLSel: 0 });
      const r = tapYesNo(leaf.yesno, tap);
      leaf.yesno = r.answered ? leaf.yesno : r;
      if (r.outcome === 'move') {
        leaf.cm = { action: 2, cell: 0 }; // changeCMCursorEff(0, 2) @0x52434
        d.rop3MenuKey = `leaf:sys:quit:move:${tap}`;
        return `quit:move:${tap}`;
      }
      if (r.answered && r.choice === 0) { // QuitGame_KeyPressed -5, _isQuitGame != 0: SM_ReleaseBgSnd + setLoadWhat(5) @0x5942c-@0x59438
        rop3StageQuitToMainMenu();
        return 'closed';
      }
      if (r.answered) { rop3CloseSysHelp('leaf:sys:quit:no'); return 'quit:no'; } // @0x5941c-@0x59428
      return 'none';
    }
    /** Leaf input: mission grid cursor + minimap dismiss + T_D_GM leaf rows
     *  (char/keyword cursor with content, sys resume/save rows, cancel out). */
    function rop3LeafTap(lx, ly, storedAct = undefined) {
      const d = canvas.dataset;
      const leaf = rop3Shell.leaf;
      if (!leaf) return 'none';
      const g = rop3.session.game;
      // SysMenu_Render @0x57028 returns before the touch scan unless the
      // sheet is settled at 0x0d, so no System act is consumed mid-motion.
      // Queue the last valid act and its coordinates during moving System paper too;
      // retain it until the render gate opens (MainFrame_PointPress @0x6e464 -> stuOnEvent @0x6e498).
      if (leaf.kind === 'sys' && !leaf.subLeaf && rop3Shell.menu && rop3Shell.menu.paper.paperMot !== 0x0d) {
        // [S08-V01-STALE-ACT] Every press supersedes a retained manual-save
        // point, hit or miss (stuOnEvent @0x8fc5c/@0x8fd58-@0x8fd74): void the
        // older snapshot so the settled render consumes the touch once.
        if (typeof rop3Host !== 'undefined') rop3Host?.saves?.supersedePendingTouch?.();
        const res = typeof rop3LeafBankAct === 'function' ? rop3LeafBankAct('sys', lx, ly) : null;
        if (res && res.act !== -1) {
          rop3ShellPendingTap = { menu: rop3Shell.menu, leaf, gen: leaf.touchGen ?? 0, act: res.act, lx, ly };
          d.rop3MenuKey = 'leaf:sys:paper-moving';
          return 'paper-moving';
        }
        rop3ShellPendingTap = null; // stuOnEvent @0x8fd58..0x8fd74 writes -1 to act slot on miss
        d.rop3MenuKey = 'leaf:sys:miss';
        return 'miss';
      }
      if (leaf.kind === 'mission' && leaf.nb) {
        // MissionMenu_Render @0x8784c reaches checkTouchPoint @0x866d4 only past
        // the in-game paper gate (0x11 @0x8789c).
        // S12-V04: A tap during paper motion 15 installs act into STU slot; MissionMenu_Render
        // returns without clearing it, then consumes it at the render tail when settled to 17.
        if (leaf.paper?.paperMot !== 0x11) {
          const act = rop3BankAct('td/T_D_IG', leaf.nb.tdPage, lx, ly);
          if (act !== -1) {
            if (typeof rop3ShellPendingTap !== 'undefined') {
              rop3ShellPendingTap = { menu: rop3Shell.menu, leaf, gen: leaf.touchGen ?? 0, act, lx, ly };
            }
            d.rop3MenuKey = 'leaf:mission:paper-moving';
            return 'paper-moving';
          }
          if (typeof rop3ShellPendingTap !== 'undefined') rop3ShellPendingTap = null; // stuOnEvent writes -1 on miss
          d.rop3MenuKey = 'leaf:mission:miss';
          return 'miss';
        }
        const act = storedAct !== undefined ? storedAct : rop3BankAct('td/T_D_IG', leaf.nb.tdPage, lx, ly);
        if (act === -1) {
          d.rop3MenuKey = 'leaf:mission:miss';
          return 'miss';
        }
        const out = nbMissionTap(leaf.nb, act);
        if (out.kind === 'cursor') {
          rop3MissionSync(leaf);
          d.rop3MenuKey = `leaf:mission:cursor:${out.idx}`;
          return `cursor:${out.idx}`;
        }
        if (out.kind === 'key') return rop3NotebookKeyNative(out.key, `tap:${act}`); // MainFrame_KeyPressed
        d.rop3MenuKey = `leaf:mission:${out.kind}`;
        return out.kind;
      }
      if (leaf.kind === 'minimap' && leaf.nb) {
        // MiniMap_Render @0x86bd0 tail-calls checkTouchPoint @0x86604 every frame.
        const act = rop3BankAct('td/T_D_IG', leaf.nb.tdPage, lx, ly);
        const out = nbMiniMapTap(act, { shown: leaf.nb.shown });
        if (out.kind === 'key') return rop3NotebookKeyNative(out.key, `tap:${act}`);
        d.rop3MenuKey = `leaf:minimap:${out.kind}`;
        return out.kind;
      }
      if (leaf.kind === 'item' && leaf.qm) {
        const q = leaf.qm;
        // QuickMenu_Render @0x89bf8 / @0x89c78 runs Quick_checkLoop @0x867e0
        // before the touch read and returns when it consumed a queued carousel
        // step (@0x89c04 / @0x89c80): the >0 arm injects RIGHT, decrements
        // @0x86820 and clears the pending touch via MainFrame_initTouchPoint
        // @0x86824; the <0 arm mirrors it @0x86830-@0x86844. A tap that is
        // pending while `loop` is nonzero is therefore dropped, never acted on.
        if (q.loop !== 0) { d.rop3MenuKey = `leaf:item:loop:${q.loop}`; return 'loop'; }
        // QuickMenu_checkTouchPoint @0x87af8 over the T_D_IG pages setState chose.
        // QuickMenu_checkTouchPoint tests EventMgr_isNtPopup before its act-code switch
        // (state 0 at @0x87c04-@0x87c0c, states 1/2 at @0x87b48-@0x87b50) and branches
        // to OK(-5) @0x87ba0. With a result notice open, any tap advances/dismisses it.
        const ctx = rop3QmCtx(q);
        if (ctx.nt) return rop3QmExec(rop3QmTap(q, -1, ctx), 'tap:notice');
        // stuGetActCode @0x8fdb8: QuickMenu_checkTouchPoint's switch uses the
        // act code stuOnEvent latched on the press, including a latched -1
        // (miss). Only the 2-arg host path scans the pages from the point.
        let hit = -1;
        if (storedAct !== undefined) {
          hit = storedAct;
        } else {
          for (const p of ROP3_QM_TD_PAGES[q.state] ?? []) { hit = rop3BankAct('td/T_D_IG', p, lx, ly); if (hit !== -1) break; }
        }
        if (hit === -1) {
          d.rop3MenuKey = 'leaf:item:miss'; return 'miss';
        }
        return rop3QmExec(rop3QmTap(q, hit, ctx), `tap:${hit}`);
      }
      if (leaf.kind === 'opt' && leaf.st && rop3Shell.menu) {
        // The *_Render routines tail-call their checkTouchPoint only past the
        // settled-sheet gate (0xd OptMainMenu @0x58bf4, 0xe sub-pages @0x58158).
        const st = leaf.st;
        if (rop3Shell.menu.paper.paperMot !== (st.page === 'main' ? 0x0d : 0x0e)) { d.rop3MenuKey = 'leaf:opt:paper-moving'; return 'paper-moving'; }
        const pages = st.page === 'main' ? [0x0e, 0x0f] : [ROP3_OPT_TD_PAGE[st.page]];
        let hit = -1;
        for (const p of pages) { hit = rop3BankAct('td/T_D_GM', p, lx, ly); if (hit !== -1) break; }
        if (hit === -1) { d.rop3MenuKey = 'leaf:opt:miss'; return 'miss'; }
        const prevPage = st.page;
        const calls = rop3OptTap(st, hit);
        if (st.page !== prevPage) leaf.touchGen = (leaf.touchGen ?? 0) + 1; // stuSetPage @0x90154: the stored act dies with the page
        return rop3OptExec(calls, `tap:${hit}`);
      }
      if (leaf.nb && (leaf.kind === 'char' || leaf.kind === 'keyword' || leaf.kind === 'timeline')) return rop3NbTap(lx, ly, storedAct);
      if (leaf.kind === 'sys' && (leaf.subLeaf === 'help' || leaf.subLeaf === 'quit')) return rop3SysSubLeafTap(leaf, lx, ly);
      const { act, page } = (storedAct !== undefined && storedAct !== -1)
        ? { act: storedAct, page: 20 }
        : rop3LeafBankAct(leaf.kind, lx, ly);
      if (act === -1) {
        d.rop3MenuKey = `leaf:${leaf.kind}:miss`;
        return 'miss';
      }
      if (act === 15004 && !leaf.subLeaf && !leaf.detail) {
        return leaf.kind === 'sys'
          ? rop3CloseSysSheet('leaf:sys:tap:-16') // DetailMenu_Close @0x59224
          : rop3CloseLeaf('key:-16'); // in-game cancel -> back
      }
      // Leaf-page tab strip (SysMenu_checkTouchPoint @0x55d38..0x55dc8,
      // OptMainMenu_checkTouchPoint @0x55e68..0x55f90): acts 15000..15003 are
      // the OTHER four tabs in strip order (the leaf's own tab skipped) ->
      // GameMenu_select(tab) @0x55c68 (cursor := tab, gmUiState 5, the tab's
      // leaf OnMsgOpen(1)).
      // CharMenu_checkTouchPoint @0x33d80, KeywordMenu_checkTouchPoint @0x6c7c0
      // and TimeLine_checkTouchPoint @0x561d8 take the same four acts, each
      // gated by GameMenu_isMovableSelect @0x55ab0 before GameMenu_select.
      const ROP3_LEAF_SELF_TAB = { char: 0, keyword: 1, timeline: 2, opt: 3, sys: 4 };
      if (rop3Shell.menu && !leaf.subLeaf && !leaf.detail && act >= 15000 && act <= 15003 && ROP3_LEAF_SELF_TAB[leaf.kind] !== undefined) {
        const self = ROP3_LEAF_SELF_TAB[leaf.kind];
        const want = (act - 15000) < self ? act - 15000 : act - 15000 + 1;
        if (self <= 2 && !isMovableSelect(want, rop3SelectPopupLive())) { d.rop3MenuKey = `leaf:${leaf.kind}:tab-refused:${want}`; return 'tab-refused'; }
        const idx = act - 15000;
        const tab = idx < self ? idx : idx + 1;
        const menu = rop3Shell.menu;
        menu.tab = tab;
        menu.box.tab = tab;
        d.rop3MenuTab = String(tab);
        return rop3OpenTabLeaf(tab);
      }
      if (leaf.kind === 'char' && act >= 15005 && act <= 15011) {
        const idx = act - 15005;
        leaf.cursor = idx;
        d.rop3LeafTitle = rop3ShellCatalog(getCharName, idx) ?? d.rop3LeafTitle;
        d.rop3LeafExtra = `cursor:${idx}:page:${page}`;
        d.rop3MenuKey = `leaf:char:cursor:${idx}`;
        return `cursor:${idx}`;
      }
      if (leaf.kind === 'keyword') {
        if (leaf.detail) {
          // [rop3-host-r4]
          // The collection adapter's dscHandlePointer is hub-mount gated; the
          // in-game leaf's keyword detail is a standalone surface (the hub is
          // NOT mounted in-game), so fall back to its pure decoder — the same
          // act table, minus the collection the publish the hub owns.
          const dsc = rop3Host.collection;
          const out = (dsc.status?.().mounted ? dsc.dscHandlePointer : dsc.dscTap)
            .call(dsc, 'keywordDsc', act, { inGame: true, isKeyImgShow: false, page });
          if (out?.key === -16) {
            leaf.detail = null;
            d.rop3MenuKey = 'leaf:keyword:detail-close';
            return 'detail-close';
          }
          if (out?.key === -3 || out?.key === -4) {
            const delta = out.key === -3 ? -1 : 1;
            const ids = Array.isArray(leaf.ids) ? leaf.ids : [];
            const next = Math.max(0, Math.min(ids.length - 1, (leaf.cursor ?? 0) + delta));
            leaf.cursor = next;
            const detailId = rop3OpenKeywordDetail(leaf, next);
            return `detail:${detailId}`;
          }
          d.rop3MenuKey = `leaf:keyword:detail:${out?.kind ?? 'none'}`;
          return 'detail';
        }
        if (act >= 15010 && act <= 15030) {
          const ids = Array.isArray(leaf.ids) ? leaf.ids : [];
          const start = Math.floor(leaf.cursor / 21) * 21;
          const idx = act - 15010 + start;
          if (idx < 0 || idx >= ids.length) { d.rop3MenuKey = 'leaf:keyword:tail'; return 'none'; }
          if (idx !== leaf.cursor) {
            leaf.cursor = idx;
            const id = ids[idx];
            const sw = rop3SafeSwitch(() => getSwitchKeywordRop3(g, id));
            const subject = sw !== null && sw >= 2 ? rop3ShellCatalog(getKeywordSubect, id) : null;
            if (subject !== null) d.rop3LeafTitle = subject;
            d.rop3LeafExtra = `cursor:${idx}:id:${id}:bit:${sw}:total:${ids.length}`;
            d.rop3MenuKey = `leaf:keyword:cursor:${idx}`;
            return `cursor:${idx}`;
          }
          const detailId = rop3OpenKeywordDetail(leaf, idx);
          return `detail:${detailId}`;
        }
      }
      if (leaf.kind === 'sys') {
        if (act >= 15005 && act <= 15008) {
          // SysMenu_checkTouchPoint @0x55d64..0x55e18: a NON-cursor row moves the
          // cursor (+ changeCMCursorEff(0, 0)); the cursor row sends -5.
          const r = act - 15005;
          if (r !== (leaf.cursor ?? 0)) {
            leaf.cursor = r;
            leaf.cm = { action: 0, cell: 0 };
            d.rop3MenuKey = `leaf:sys:move:${r}`;
            return `sys:move:${r}`;
          }
          return rop3SysActivate(r);
        }
        d.rop3MenuKey = `leaf:sys:act:${act}`; // 15000..15003 GameMenu_select / 15004 key -16 (host routes)
        return `act:${act}`;
      }
      // OptMainMenu rows (@0x53cb4 dispatch, PC+8 base 0x53cd8): row 0 volume
      // -> SM_SetVolume @0x8a27c store + live apply, rows 1/2 the on/off gates
      // @0x8a09c/@0x8a0bc, the rest the DEFAULT no-op @0x53d40. The audio
      // adapter owns the rows; it persists through the saves options lane.
      d.rop3MenuKey = `leaf:${leaf.kind}:act:${act}`;
      return `act:${act}`;
    }
    /* ---------------- out-of-game collection (_bInGame 0) ----------------
     * CollMain_OnMsgOpen @0x8e05c and its leaves (CharMenu / CharInfoMenu /
     * CharDscMenu / KeywordMenu / KeywordDscMenu / MissionMenu / EndingMenu /
     * EndDscMenu) run their native state machines (src/packs/rop3/render/notebook.js,
     * Unicorn-pinned by tests/rop3-parity-notebook.test.js) over the start
     * menu's paper; rop3CollectionSlice paints one frame per title slice and
     * runs CollMain_Proc (the reward / save popups). */
    const ROP3_COLL_LCD = { W: 240, H: 400, CX: 120, CY: 200 };
    const ROP3_COLL_VIEWS = Object.freeze({ 0: 'CharMenu', 1: 'KeywordMenu', 2: 'ending', 3: 'MissionMenu' });
    let rop3CollGlobals = null; // CollMain_initGlobal @0x8bac4: the flags + counters live for the process
    function rop3CollBits2(bytes, id) { return ((bytes?.[id >> 2] ?? 0) >> ((3 - (id & 3)) * 2)) & 3; }
    /** The four GameData open counters CollMain_checkCompPercent reads. */
    function rop3CollCounts() {
      const g = rop3.session.game;
      const p = rop3.session.profile ?? {};
      const count = (n, f) => { let c = 0; for (let i = 0; i < n; i += 1) if (f(i)) c += 1; return c; };
      return {
        charCnt: count(100, (i) => (rop3SafeSwitch(() => getSwitchProfileRop3(g, i)) ?? 0) !== 0),
        keyCnt: count(210, (i) => (rop3SafeSwitch(() => getSwitchKeywordRop3(g, i)) ?? 0) !== 0),
        endCnt: count(30, (i) => (((p.endings?.[i >> 3] ?? 0) >> (i & 7)) & 1) !== 0),
        missionCnt: count(20, (i) => (rop3SafeSwitch(() => getSwitchMissionRop3(g, i)) ?? 0) !== 0),
      };
    }
    function rop3CollCompCtx(cs) {
      const g = rop3.session.game;
      return {
        ...rop3CollCounts(),
        collItem: (k) => (cs.cashRec.collItem[k] ?? 0) & 1,
        mission: (i) => rop3SafeSwitch(() => getSwitchMissionRop3(g, i)) ?? 0,
      };
    }
    function rop3CollListUp(ch) { return rop3CollBits2(rop3.session.game?.listUpCharBytes, ch); }
    function rop3CollCharSprite(ch) {
      // ORIGINAL-BUG P3-S07-22: CharMenu_loadSprite reads current-run switch 10 instead of persistent list-up switch 10
      const usePersistent = typeof rop3PatchEnabled === 'function' && rop3PatchEnabled('ROP3-B20', 'rop3CollCharSprite', { ch });
      const sw10 = usePersistent
        ? (rop3CollListUp(10) ?? 0)
        : (rop3SafeSwitch(() => getSwitchCharRop3(rop3.session.game, 10)) ?? 0);
      return nbCharSpriteIds(ch, { sw10: (sw10 & 0xff) !== 0, inGame: false, notShow: rop3NbNotShow });
    }
    function rop3CollPublish() {
      const cs = rop3Shell.collection;
      const d = canvas.dataset;
      if (!cs) return;
      d.rop3CollectionView = cs.view;
      d.rop3CollectionState = String(cs.coll.state);
      d.rop3CollectionCursor = String(cs.coll.mm.cur);
      d.rop3CollectionPct = String(cs.coll.pct);
      if (cs.view === 'ending' || cs.view === 'enddsc') {
        const cur = cs.end.mm.cur;
        const t = rop3CollectionTitleFor('ending', cur);
        if (t !== null) d.rop3CollectionTitle = t;
        const section = rop3SafeSwitch(() => getEndSection(rop3Catalogs, cur));
        const label = section !== null ? rop3ShellText('t/T_MAINM', 0x14 + section) : null;
        if (label !== null) d.rop3CollectionSection = label;
      } else if (cs.view === 'MissionMenu') {
        const t = rop3CollectionTitleFor('MissionMenu', cs.mission.mm.cur);
        if (t !== null) d.rop3CollectionTitle = t;
      } else if (cs.view === 'CharMenu' || cs.view === 'charinfo' || cs.view === 'chardsc') {
        const ch = cs.char.ids[cs.char.mm.cur];
        const t = ch !== undefined ? rop3CollectionTitleFor('CharMenu', ch) : null;
        if (t !== null) d.rop3CollectionTitle = t;
      } else if (cs.view === 'KeywordMenu' || cs.view === 'keyworddsc') {
        const t = rop3CollectionTitleFor('KeywordMenu', cs.kw.mm.cur, cs.kw.ids);
        if (t !== null) d.rop3CollectionTitle = t; else delete d.rop3CollectionTitle;
      }
    }
    function rop3OpenCollection(fresh = true) {
      if (fresh) rop3CollResLoaded = true;
      // StartMenu_select row 2 -> CollMain_OnMsgOpen(1) @0x8e05c: when r0 != 0
      // (fresh === true), calls GameData_loadItemData @0x8e084 (loading it_e into
      // live _bag) + CollMain_loadRes + setMenu(4, 1, 4) + checkCompPercent(1).
      // CollMain_OnMsgOpen(0) (fresh === false) and cold KeywordMenu/CharMenu
      // opens read live globals without calling loadKGameData or loadItemData.
      rop3CollTapPending = null;
      rop3CollGlobals ??= nbCollCreate({ cold: true });
      const cashRec = (() => { try { return rop3Host.saves.loadCashData(); } catch { return { cash: [0, 0, 0, 0, 0], collItem: [0, 0, 0, 0] }; } })();
      let bag = Array.isArray(rop3.session?.game?.itemSlots) ? [...rop3.session.game.itemSlots] : [];
      if (fresh) {
        try { bag = [...(rop3Host.saves.peekStoredRun()?.item?.itemSlots ?? [])]; } catch { bag = []; }
        if (rop3.session?.game) rop3.session.game.itemSlots = [...bag];
      }
      // [P3-S21-13] `gen` is the collection view generation: every view change
      // invalidates an in-flight paint (the native resource load completes
      // before the element is installed, so a retired page never repaints).
      const cs = { view: 'main', gen: 0, coll: rop3CollGlobals, cashRec, bag, imgShown: false };
      rop3Shell.collection = cs;
      if (fresh) nbCollOpen(cs.coll, true, rop3CollCompCtx(cs));
      else nbCollOpen(cs.coll, false, null);
      rop3Host.collection.mount();
      const d = canvas.dataset;
      const rows = [0xd, 0xe, 0xf, 0x10].map((id) => rop3ShellText('t/T_MAINM', id));
      d.rop3CollectionRows = JSON.stringify(rows);
      d.rop3MenuKey = 'collection:open';
      rop3CollPublish();
      return 'collection:open';
    }
    function rop3CloseCollection(via = 'close') {
      rop3CollResLoaded = false;
      rop3CollHold = null;
      // CollMain_freeRes @0x8dd2c + StartMenu_OnMsgOpen(0) @0x8efd4: paper straight to 0x11, CMEff(0, 1).
      rop3CollTapPending = null;
      rop3Shell.collection = null;
      try { rop3Host.collection.unmount(); } catch { /* already down */ }
      try { rop3.openStartMenu?.(false, { skipAnim: () => rop3OptionCells()[8] === 1 }); } catch { /* start menu repaints anyway */ }
      try { rop3Host.title?.returnToStartMenu?.(); } catch { /* unit double without returnToStartMenu */ }
      canvas.dataset.rop3CollectionView = 'closed';
      canvas.dataset.rop3MenuKey = via;
      return 'collection:closed';
    }
    /* ---------------- [P3-C27] out-of-game Help / Options (_bInGame 0) ----------------
     * MainMenu_selMain @0x70f3c rows 1/2 (@0x70f8c-@0x70f98): HelpMenu_OnMsgOpen(1) @0x52cdc and
     * OptMainMenu_OnMsgOpen(1) @0x557a8 over the main-menu frame: paper 0xf (@0x52d6c / @0x558c4),
     * touch on td/T_D_MM (help 0x14; options 0x15/0x17/0x18/0x19), -16 back to MainMenu_OnMsgOpen(0)
     * (@0x595c0 / OptMainMenu_KeyPressed). No SoundMgr call on either open: the main-menu BGM keeps
     * playing; only the Sound page releases / restores it (Step 3's loaded latch). */
    // MainFrame_PointPress @0x6e464 stores ONE act in the stu slot
    // (stuOnEvent @0x6e498); the owner's Render draws, then stuExistActCode +
    // checkTouchPoint consume it (stuInitTouchPoint @0x8fe18 clears it). The
    // pending slot has native page/owner lifecycle: cleared on stuSetPage
    // (0x90154) / element changes and menu close, with the press act resolved
    // at press time.
    let rop3TitleLeafPendingTap = null;
    function rop3OpenTitleLeaf(kind) {
      if (typeof rop3Host !== 'undefined' && rop3Host.saves?.quickSavePopup) rop3Host.saves.quickSavePopup.deferred = true;
      const d = canvas.dataset;
      d.rop3Leaf = 'closed';
      // GameMenu_changePaperState @0x52198 reads _iOptionSel[8] (menu speed) in and out of game
      const paper = createPaperMachine({ inGame: () => false, skipAnim: () => rop3OptionCells()[8] === 1 });
      let mainSel = 0;
      try { mainSel = rop3Host.title.status()?.menuSel ?? 0; } catch { mainSel = 0; }
      const leaf = { kind, paper, mainSel };
      rop3Shell.titleLeaf = leaf;
      rop3TitleLeafPendingTap = null;
      if (kind === 'help') {
        paper.changePaperState(0x0f); // HelpMenu_OnMsgOpen @0x52d6c/@0x52d70 (_bInGame 0)
        leaf.help = rop3HelpSetText({ page: 0, scroll: 0, lines: 0 }, 0); // setMenu(_helpMenu, 8, 1, 8) @0x52da4 + HelpMenu_setText(0) @0x52dac
      } else {
        const st = createRoP3OptState({ sel: rop3OptionCells(), inGame: false });
        st.policy = (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))();
        st.sel = rop3OptionCells(); // the live _iOptionSel cells (shared with the in-game leaf)
        leaf.st = st;
        rop3TitleOptExec(rop3OptOpenMain(st, true), 'open'); // setMenu(5) @0x558b0, paper 0xf @0x558c4, CMEff (0,1)/(1,2*sel[9]+0xf)
      }
      d.rop3TitleLeaf = kind;
      d.rop3MenuKey = `title-leaf:${kind}:open`;
      return `title-leaf:${kind}`;
    }
    /** MainMenu_OnMsgOpen(0) @0x71308: setSelMot(curSel*2) @0x7131c + stuSetPage(3) — the cursor
     *  survives, no initVal, no audio. */
    function rop3CloseTitleLeaf(via) {
      rop3Shell.titleLeaf = null;
      rop3TitleLeafPendingTap = null; // stuSetPage(3) @0x71328 clears pending act (stuClear @0x8fe3c)
      try { rop3.resetMainMenu(); } catch { /* the next main-menu frame re-runs setSelMot anyway */ }
      const d = canvas.dataset;
      d.rop3TitleLeaf = 'closed';
      d.rop3MenuKey = via;
      return 'title-leaf:closed';
    }
    function rop3GameMenuTabSelect(goRight, via) {
      // ORIGINAL-BUG P3-S07-19: OptMainMenu_KeyPressed / TimeLine_KeyProc dispatches key 1/3 to GameMenu_LeftRight without _bInGame check, cycling persistent _gameMenu tabs
      if (!rop3GameStarted && typeof rop3PatchEnabled === 'function' && rop3PatchEnabled('ROP3-B02', 'rop3GameMenuTabSelect', { goRight, via })) {
        return 'refuse';
      }
      if (rop3GameMenu.count === 0) {
        rop3GameMenu.cur += (goRight ? 1 : -1);
      } else {
        rop3GameMenu.cur = (rop3GameMenu.cur + (goRight ? 1 : rop3GameMenu.count - 1)) % rop3GameMenu.count;
      }
      if (rop3GameMenu.cur < 0 || rop3GameMenu.cur > 4) {
        // GameMenu_select @0x55c68 unsigned cmp rejects < 0 or > 4; leave current screen active
        return 'refuse';
      }
      return rop3PreGameSelectTab(rop3GameMenu.cur, via);
    }
    /** The out-of-game OptMainMenu trace executor (rop3OptExec's arms minus the GameMenu strip). */
    function rop3TitleOptExec(calls, via) {
      const d = canvas.dataset;
      const leaf = rop3Shell.titleLeaf;
      if (!leaf || leaf.kind !== 'opt') return 'none';
      let out = `title-opt:${via}`;
      let netConn = null;
      const audio = (e) => { try { rop3Host.audio.handle(e); } catch { /* reducer */ } };
      const duplicateCount = (() => (typeof countRop3OptPlayBg === 'function' ? countRop3OptPlayBg(calls) : 0))();
      for (const [name, arg, arg2] of calls) {
        if (name === 'res_freeBGMSound') audio({ type: 'menu', menu: 'options', phase: 'open' }); // OptSndMenu_OnMsgOpen @0x53ab8
        else if (name === 'SM_StopSound') { try { rop3Host.audio.stopSound?.(); } catch { /* adapter best-effort */ } }
        // ORIGINAL-BUG P3-S16-R2-04: OptSndMenu_KeyPressed @0x59d70 and @0x59c00 both execute SM_PlayBg on Back in-game; do not coalesce.
        else if (name === 'SM_PlayBg') audio({ type: 'menu', menu: 'options', phase: 'close', duplicateCount }); // @0x59c00
        else if (name === 'SM_SetVolume') audio({ type: 'options', row: 0, value: arg ? 5 : 0 });
        else if (name === 'SM_SetPlayBGM') audio({ type: 'options', row: 1, value: arg });
        else if (name === 'SM_SetPlayEff') audio({ type: 'options', row: 2, value: arg });
        else if (name === 'SM_Vibrator') { if (rop3OptionCells()[9]) { try { globalThis.navigator?.vibrate?.(arg); } catch { /* no vibrator */ } } }
        else if (name === 'MyTimer_changeDefaultFps') d.rop3OptionFps = String(arg);
        else if (name === 'GameData_saveType') { // OptMainMenu_ifChangeThenSave @0x533d4 -> saveType(4) -> "o_g"
          try { rop3Host.saves.saveOptData?.({ sel: rop3OptionCells(), didAgreeSmsCnt: rop3OptSms }); } catch { /* best-effort */ }
        } else if (name === 'GameMenu_changePaperState') leaf.paper.changePaperState(arg);
        else if (name === 'MainMenu_OnMsgOpen') { out = rop3CloseTitleLeaf(`title-opt:${via}`); break; } // -16 out of game
        else if (name === 'NetMenu_setConnType') netConn = arg;
        else if (name === 'NetMenu_changeNetState') { out = rop3OpenFrontNet({ conn: netConn ?? 7, init: arg, state: arg2 }); break; } // @0x5578c-@0x55798
        else if (name === 'GameMenu_LeftRight') {
          const res = rop3GameMenuTabSelect(arg === 0x33, via);
          if (res === 'refuse') return out;
          out = res;
          break;
        }
        else if (name === 'MainFrame_KeyPressed') return rop3TitleLeafKeyNative(arg, `${via}>key:${arg}`);
      }
      const st = rop3Shell.titleLeaf?.kind === 'opt' ? rop3Shell.titleLeaf.st : null;
      if (st) { d.rop3OptPage = st.page; d.rop3OptCursor = String(st.cur[st.page]); d.rop3OptSel = st.sel.join(','); }
      d.rop3MenuKey = out;
      return out;
    }
    /** One native key code on the open title leaf (HelpMenu_KeyPressed @0x59444 / the OptMenu handlers). */
    function rop3TitleLeafKeyNative(code, via) {
      const leaf = rop3Shell.titleLeaf;
      if (!leaf) return 'none';
      // Only Options changes stu pages; HelpMenu_setText @0x527fc preserves the pending act.
      const prevPage = leaf.kind === 'opt' ? leaf.st?.page : undefined;
      let res;
      if (leaf.kind === 'opt') {
        res = rop3TitleOptExec(rop3OptKey(leaf.st, code, { paperMot: leaf.paper.paperMot, isMoving: isMovingPaperMot, policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() }), via);
      } else if (isMovingPaperMot(leaf.paper.paperMot)) {
        return 'paper-moving'; // @0x5944c-@0x5945c
      } else if (code === -16) {
        return rop3CloseTitleLeaf(`title-help:${via}`); // HelpMenu_freeRes @0x595a4; _bInGame 0 -> @0x595c0
      } else {
        const step = rop3OptionCells()[7] === 1 ? 6 : 2;
        const lines = rop3HelpLines(leaf.help.page);
        leaf.help.lines = lines;
        leaf.help.maxScroll = rop3HelpPageScroll(lines, { step });
        if (leaf.help.scroll < 0 || leaf.help.scroll > leaf.help.maxScroll) {
          leaf.help.scroll = Math.max(0, Math.min(leaf.help.maxScroll, leaf.help.scroll));
        }
        const r = rop3HelpKey(leaf.help, code, { lines: leaf.help.lines, step, setText: rop3HelpSetText });
        canvas.dataset.rop3HelpPage = `${leaf.help.page}:${leaf.help.scroll}`;
        res = `title-help:${r.kind}`;
      }
      const curPage = leaf.kind === 'opt' ? leaf.st?.page : undefined;
      if (curPage !== prevPage) {
        rop3TitleLeafPendingTap = null;
      }
      return res;
    }
    function rop3TitleLeafKey(mapped) {
      const code = ROP3_OPT_NATIVE_KEY[mapped]; // up -1, down -2, left -3, right -4, OK -5, CLR -16
      if (!Number.isInteger(code)) return 'none';
      return rop3TitleLeafKeyNative(code, `key:${mapped}`);
    }
    function rop3TitleLeafTap(lx, ly, storedAct = undefined) {
      const leaf = rop3Shell.titleLeaf;
      const d = canvas.dataset;
      if (!leaf) return 'none';
      const prevPage = leaf.kind === 'opt' ? leaf.st?.page : undefined;
      const mot = leaf.paper.paperMot;
      let out;
      if (leaf.kind === 'help') {
        if (mot !== 0x11) return 'paper-moving'; // HelpMenu_Render gate @0x56d88 before the scan @0x56efc
        const act = storedAct !== undefined && storedAct !== -1
          ? storedAct
          : (typeof rop3BankAct === 'function' ? rop3BankAct('td/T_D_MM', ROP3_HELP_TD_PAGE_OUT, lx, ly) : -1);
        const r = rop3HelpTap(act, { page: leaf.help.page, inGame: false });
        if (r.kind === 'page') { rop3HelpSetText(leaf.help, r.page); d.rop3HelpPage = `${r.page}:0`; out = `title-help:page:${r.page}`; }
        else if (r.kind === 'key') out = rop3TitleLeafKeyNative(r.key, `tap:${act}`);
        else out = act === -1 ? 'miss' : 'none';
      } else {
        const st = leaf.st;
        if (st.page === 'main' && mot !== 0x11) return 'paper-moving'; // OptMainMenu_Render gate (out of game 0x11); sub-pages scan ungated
        const act = storedAct !== undefined && storedAct !== -1
          ? storedAct
          : (typeof rop3BankAct === 'function' && typeof ROP3_OPT_TD_PAGES_OUT !== 'undefined'
            ? rop3BankAct('td/T_D_MM', ROP3_OPT_TD_PAGES_OUT[st.page], lx, ly)
            : -1);
        if (act === -1) { d.rop3MenuKey = 'title-opt:miss'; return 'miss'; }
        out = rop3TitleOptExec(rop3OptTap(st, act), `tap:${act}`);
      }
      const curPage = leaf.kind === 'opt' ? leaf.st?.page : undefined;
      if (curPage !== prevPage) {
        rop3TitleLeafPendingTap = null;
      }
      return out;
    }
    let rop3TitleLeafBusy = false;
    let rop3TitleLeafPending = null;
    function rop3DeferTitleLeafTap(lx, ly) {
      const leaf = rop3Shell.titleLeaf;
      let act = -1;
      try {
        if (leaf?.kind === 'help') {
          act = rop3BankAct('td/T_D_MM', ROP3_HELP_TD_PAGE_OUT, lx, ly);
        } else if (leaf?.kind === 'opt' && leaf.st) {
          act = rop3BankAct('td/T_D_MM', ROP3_OPT_TD_PAGES_OUT[leaf.st.page], lx, ly);
        }
      } catch {
        act = -1;
      }
      const page = leaf?.kind === 'opt' ? leaf.st?.page : undefined;
      rop3TitleLeafPendingTap = { owner: leaf, page, act, lx, ly };
      canvas.dataset.rop3MenuTap = `title-leaf:queued:${lx},${ly}`;
      return 'queued';
    }
    async function rop3TitleLeafSlice() {
      const leaf = rop3Shell.titleLeaf;
      if (!leaf) return undefined;
      if ((typeof rop3TitleLeafBusy !== 'undefined' && rop3TitleLeafBusy) || rop3TitleLeafPending) return rop3TitleLeafPending;
      if (typeof rop3TitleLeafBusy !== 'undefined') rop3TitleLeafBusy = true;
      const step = rop3OptionCells()[7] === 1 ? 6 : 2; // MenuFrame_initPageText @0x7824c: 스크롤 (_iOptionSel[7])
      if (leaf.kind === 'help') {
        const lines = rop3HelpLines(leaf.help.page);
        leaf.help.lines = lines;
        leaf.help.maxScroll = rop3HelpPageScroll(lines, { step });
        if (leaf.help.scroll < 0 || leaf.help.scroll > leaf.help.maxScroll) {
          leaf.help.scroll = Math.max(0, Math.min(leaf.help.maxScroll, leaf.help.scroll));
          canvas.dataset.rop3HelpPage = `${leaf.help.page}:${leaf.help.scroll}`;
        }
      }
      const paintPage = leaf.kind === 'opt' ? leaf.st?.page : undefined;
      const plan = leaf.kind === 'help'
        ? { kind: 'help', page: leaf.help.page, scroll: leaf.help.scroll,
          title: rop3ShellText('t/T_HELP_Android', 0) ?? '',
          pageText: rop3ShellText('t/T_HELP_Android', leaf.help.page + 1) ?? '',
          step }
        : { kind: 'opt', st: leaf.st, text: (id) => rop3ShellText('t/T_SYS', id) ?? '' };
      rop3TitleLeafPending = (async () => {
        try {
          const r = await rop3.paintTitleLeafFrame({ leaf: plan, paper: leaf.paper, mainSel: leaf.mainSel });
          if (rop3Shell.titleLeaf === leaf) {
            if (leaf.kind === 'help' && leaf.help.page === plan.page && Number.isInteger(r?.helpLines)) {
              leaf.help.lines = r.helpLines;
              leaf.help.maxScroll = rop3HelpPageScroll(r.helpLines, { step: plan.step });
              if (leaf.help.scroll < 0 || leaf.help.scroll > leaf.help.maxScroll) {
                leaf.help.scroll = Math.max(0, Math.min(leaf.help.maxScroll, leaf.help.scroll));
                canvas.dataset.rop3HelpPage = `${leaf.help.page}:${leaf.help.scroll}`;
              }
            }
            canvas.dataset.rop3TitleLeafPaint = `${leaf.kind}:${r?.paperMot}`;
            const curPage = leaf.kind === 'opt' ? leaf.st?.page : undefined;
            if (typeof rop3TitleLeafPendingTap !== 'undefined' && rop3TitleLeafPendingTap && rop3TitleLeafPendingTap.owner === leaf && rop3TitleLeafPendingTap.page !== curPage) {
              rop3TitleLeafPendingTap = null;
            }
            // Render tail: the owner draws first, then consumes the stored act.
            // Old in-flight paints cannot consume a new page's act (stuSetPage @0x90154).
            if (typeof rop3TitleLeafPendingTap !== 'undefined' && rop3TitleLeafPendingTap && rop3TitleLeafPendingTap.owner === leaf && rop3Shell.titleLeaf === leaf && rop3TitleLeafPendingTap.page === paintPage && curPage === paintPage) {
              const tap = rop3TitleLeafPendingTap;
              rop3TitleLeafPendingTap = null;
              const out = rop3TitleLeafTap(tap.lx, tap.ly, tap.act);
              canvas.dataset.rop3TitleLeafTap = `${tap.lx},${tap.ly}:${out}`;
              if (out === 'paper-moving' && rop3Shell.titleLeaf === leaf) rop3TitleLeafPendingTap = tap; // the act stays stored
            }
          }
        } catch (error) {
          canvas.dataset.rop3TitleLeafError = String(error?.message ?? error);
        } finally {
          if (typeof rop3TitleLeafBusy !== 'undefined') rop3TitleLeafBusy = false;
          rop3TitleLeafPending = null;
        }
      })();
      return rop3TitleLeafPending;
    }

    let rop3PreGameTimeLineBusy = false;
    function rop3PreGameTimeLineSlice({ holdStepped = false } = {}) {
      const leaf = rop3Shell.leaf;
      if (!leaf || leaf.kind !== 'timeline' || rop3PreGameTimeLineBusy) return undefined;
      rop3PreGameTimeLineBusy = true;
      // In rop3GameSlice, rop3NbHoldStep runs before owner dispatch (timerCB
      // Process @0x7ea68 before Render @0x7ea6c) and passes holdStepped: true.
      // Direct slice callers still run rop3NbHoldStep here.
      if (!holdStepped && typeof rop3NbHoldStep === 'function') {
        rop3NbHoldStep(typeof rop3WallNow === 'function' ? rop3WallNow() : performance.now());
      }
      const liveLeaf = rop3Shell.leaf;
      if (liveLeaf !== leaf || !liveLeaf || liveLeaf.kind !== 'timeline') {
        rop3PreGameTimeLineBusy = false;
        return undefined;
      }
      const paintGen = liveLeaf.touchGen ?? 0;
      const plan = rop3NbLeafPlan(liveLeaf);
      const trackPaint = typeof rop3TrackActivePaint === 'function' ? rop3TrackActivePaint : (p) => p;
      // S12-V02: TimeLine_Render @0x58fa0 calls GameMenu_drawDefaultBg @0x58fc4 before
      // reading paper motion 13 @0x58fd4, so the frame advancing motion 9 to 13 draws content immediately.
      return trackPaint(rop3.paintCollectionFrame({
        paper: liveLeaf.paper,
        advanceDefaultBg: true,
        describe: ({ maxFrame, lcd, gui16 }) => {
          const paperMot = liveLeaf.paper ? liveLeaf.paper.paperMot : 0xd;
          return plan.describe({ paperMot, maxFrame, lcd, gui16 });
        },
        text: rop3NotebookTextOf, cat: rop3Catalogs, mainSel: 2,
      })
        .then((r) => {
          canvas.dataset.rop3LeafPaint = `${liveLeaf.kind}:${r.paperMot}`;
          if (rop3Shell.leaf !== liveLeaf || typeof rop3ShellPendingTap === 'undefined' || !rop3ShellPendingTap) return;
          const curGen = liveLeaf.touchGen ?? 0;
          if (rop3ShellPendingTap.menu !== rop3Shell.menu || rop3ShellPendingTap.leaf !== liveLeaf || (rop3ShellPendingTap.gen ?? 0) !== curGen) {
            rop3ShellPendingTap = null;
          } else if (paintGen === curGen) {
            const tap = rop3ShellPendingTap;
            rop3ShellPendingTap = null;
            const out = rop3LeafTap(tap.lx, tap.ly, tap.act);
            canvas.dataset.rop3SoftkeyTap = `${tap.lx},${tap.ly}:shell:${out}`;
            if (out === 'paper-moving' && rop3Shell.leaf === liveLeaf) rop3ShellPendingTap = tap;
          }
        })
        .catch((error) => { canvas.dataset.rop3LeafError = String(error?.message ?? error); })
        .finally(() => { rop3PreGameTimeLineBusy = false; }));
    }

    let rop3PreGameSysBusy = false;
    function rop3PreGameSysSlice() {
      const leaf = rop3Shell.leaf;
      if (!leaf || leaf.kind !== 'sys' || rop3PreGameSysBusy) return undefined;
      rop3PreGameSysBusy = true;
      leaf.cm ??= { action: 1, cell: 0 };
      const trackPaint = typeof rop3TrackActivePaint === 'function' ? rop3TrackActivePaint : (p) => p;
      return trackPaint(rop3.paintCollectionFrame({
        paper: leaf.paper,
        describe: ({ maxFrame, lcd }) => {
          const calls = [['GameMenu_drawDefaultBg']];
          const paperMot = leaf.paper ? leaf.paper.paperMot : 0xd;
          if (leaf.subLeaf === 'quit' && leaf.yesno) {
            leaf.cm ??= { action: 3, cell: 0 };
            const q = describeRoP3QuitLeaf({
              paperMot,
              yesSel: leaf.yesno.isYesNoLSel ? 1 : 0,
              body: rop3ShellText('t/T_GM', 6) ?? '',
              yes: rop3ShellText('t/T_SYS', 0) ?? '',
              no: rop3ShellText('t/T_SYS', 1) ?? '',
              cm: leaf.cm,
              maxFrame, lcd,
            });
            leaf.cm = q.cm;
            calls.push(...q.draws);
          } else if (leaf.subLeaf === 'help' && leaf.help) {
            const step = rop3OptionCells()[7] === 1 ? 6 : 2;
            const lines = rop3HelpLines(leaf.help.page);
            leaf.help.lines = lines;
            leaf.help.maxScroll = rop3HelpPageScroll(lines, { step });
            if (leaf.help.scroll < 0 || leaf.help.scroll > leaf.help.maxScroll) {
              leaf.help.scroll = Math.max(0, Math.min(leaf.help.maxScroll, leaf.help.scroll));
            }
            calls.push(...describeRoP3HelpLeaf({
              paperMot,
              page: leaf.help.page,
              scroll: leaf.help.scroll,
              title: rop3ShellText('t/T_HELP_Android', 0) ?? '',
              pageText: rop3ShellText('t/T_HELP_Android', leaf.help.page + 1) ?? '',
              lineCount: lines,
              step,
              lcd,
              inGame: true,
            }));
          } else {
            const popup = rop3Host.saves.quickSavePopup;
            const s = describeRoP3SysLeaf({
              paperMot,
              curSel: leaf.cursor ?? 0,
              labels: [0, 1, 2, 3].map((i) => rop3ShellText('t/T_GM', i) ?? ''),
              cm: leaf.cm,
              saving: popup ? { text: popup.text ?? '' } : null,
              maxFrame, lcd,
            });
            leaf.cm = s.cm;
            calls.push(...s.draws);
          }
          return calls;
        },
        text: rop3NotebookTextOf, cat: rop3Catalogs, mainSel: 2,
      })
        .then((r) => {
          canvas.dataset.rop3LeafPaint = `${leaf.kind}:${r.paperMot}`;
        })
        .catch((error) => { canvas.dataset.rop3LeafError = String(error?.message ?? error); })
        .finally(() => { rop3PreGameSysBusy = false; }));
    }

    function rop3PreGameTimeLineKey(mapped) {
      const leaf = rop3Shell.leaf;
      if (!leaf || leaf.kind !== 'timeline') return 'none';
      // S12-06: the out-of-game owner is still TimeLine_KeyPressed/KeyProc: every
      // admitted key is latched at 0x541c8 and 1/3/CLR only act when the Proc
      // consumes them at 0x5a0bc/0x5a168 (a release before Proc cancels them).
      return `leaf:${rop3NbKey(ROP3_NB_NATIVE_KEY[mapped] ?? -9999, `key:${mapped}`)}`;
    }

    function rop3PreGameSysKey(mapped) {
      const leaf = rop3Shell.leaf;
      if (!leaf || leaf.kind !== 'sys') return 'none';
      const popup = rop3Host.saves?.quickSavePopup;
      const saveState = popup ? (rop3Host.saves.status?.().quickSaveState ?? 1) : null;
      if (popup && saveState !== 0) {
        // Scripted collection save: QuickSave_KeyPressed @0x53020 owns every
        // key (step 1 closes on any key; steps 2/3 swallow).
        const r = rop3Host.saves.handleKey(mapped);
        canvas.dataset.rop3MenuKey = `quicksave:${r?.closed === true ? 'close' : (r?.step ?? 'none')}`;
        return `quicksave:${r?.closed === true ? 'close' : (r?.step ?? 'none')}`;
      }
      if (isMovingPaperMot(leaf.paper?.paperMot)) {
        canvas.dataset.rop3MenuKey = 'leaf:sys:paper-moving';
        return 'paper-moving';
      }
      if (leaf.subLeaf === 'quit') {
        if (mapped === 'left' || mapped === 'right') {
          leaf.yesno ??= createYesNo({ isYesNoLSel: 0 });
          leaf.yesno.isYesNoLSel = leaf.yesno.isYesNoLSel ? 0 : 1;
          leaf.cm = { action: 2, cell: 0 };
          canvas.dataset.rop3MenuKey = `leaf:sys:quit:move:${leaf.yesno.isYesNoLSel ? 0 : 1}`;
          return `quit:move:${leaf.yesno.isYesNoLSel ? 0 : 1}`;
        }
        if (mapped === 'OK' || mapped === 'Enter') {
          if (leaf.yesno?.isYesNoLSel === 1) {
            rop3StageQuitToMainMenu();
            return 'closed';
          }
          return rop3CloseSysHelp('leaf:sys:quit:no');
        }
        if (mapped === 'CLR' || mapped === 'Escape') {
          return rop3CloseSysHelp('leaf:sys:quit:cancel');
        }
        return 'none';
      }
      if (leaf.subLeaf === 'help') {
        const code = { CLR: -16, Escape: -16, up: -1, down: -2, left: -3, right: -4 }[mapped] ?? 0;
        if (code !== 0) return rop3SysHelpKeyNative(code, `key:${mapped}`);
        return 'none';
      }
      // SysMenu_KeyPressed @0x59600 table @0x5962c..0x5974c routes UD, 1/3 and CLR
      // without testing _iSaveStep: manual save notice is non-modal for keyboard navigation.
      const modalVerdict = typeof rop3MaybeModalPreGameSysKey === 'function' ? rop3MaybeModalPreGameSysKey(mapped) : null;
      if (modalVerdict) return modalVerdict;
      if (mapped === 'up' || mapped === 'down') {
        const next = ((leaf.cursor ?? 0) + (mapped === 'up' ? 3 : 1)) % 4;
        leaf.cursor = next;
        leaf.cm = { action: 0, cell: 0 };
        canvas.dataset.rop3MenuKey = `leaf:sys:cursor:${next}`;
        return `cursor:${next}`;
      }
      if (mapped === '1' || mapped === '3') {
        // ORIGINAL-BUG P3-S07-R2-12: SysMenu_KeyPressed @0x59754 routes 1/3 to GameMenu_LeftRight without testing _iSaveStep; manual save notice is non-modal and parked on exit
        // ORIGINAL-BUG P3-S15-R2-01: SysMenu_KeyPressed @0x59730/@0x59738
        // routes digits 1/3 to GameMenu_LeftRight @0x56318 with no _iSaveStep
        // guard, so a standing manual-save notice does not stop tab changes.
        if (rop3Host.saves?.quickSavePopup) {
          rop3Host.saves.quickSavePopup.deferred = true;
        }
        const res = rop3GameMenuTabSelect(mapped === '3', `sys:key:${mapped}`);
        if (res !== 'refuse') return res;
      }
      if (mapped === 'CLR' || mapped === 'Escape') {
        // ORIGINAL-BUG P3-S07-R2-12: SysMenu_KeyPressed @0x59760-64 routes CLR to DetailMenu_Close without testing _iSaveStep; manual save notice is non-modal and parked on exit
        if (rop3Host.saves?.quickSavePopup) {
          rop3Host.saves.quickSavePopup.deferred = true;
        }
        return rop3DetailMenuClose('leaf:sys:close');
      }
      if (mapped === 'OK' || mapped === 'Enter') {
        // ORIGINAL-BUG P3-S15-R2-01: SysMenu_KeyPressed @0x59768 loads
        // _sysMenu.curSel and tail-calls SysMenu_select @0x5674c; with step 1
        // the Save row closes the notice, but after DOWN the hidden cursor can
        // select Help (@0x567b8) while _iSaveStep stays 1.
        return rop3SysActivate(leaf.cursor ?? 0);
      }
      return 'none';
    }

    function rop3PreGameSysTap(lx, ly) {
      const leaf = rop3Shell.leaf;
      if (!leaf || leaf.kind !== 'sys') return 'none';
      if (rop3Host.saves?.quickSavePopup && !rop3Host.saves.quickSavePopup.deferred && !leaf.subLeaf) {
        if (rop3Host.saves.saveStep === 4) return (() => (typeof handleBlockedSaveTouch === 'function' ? handleBlockedSaveTouch(rop3Host.saves, typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null) : 'quicksave:blocked-ignore'))();
        // SysMenu_checkTouchPoint @0x55cf8 accepts the point at step 1 and
        // injects -5 (@0x55dd0-@0x55e18) -> SysMenu_select(curSel); at steps
        // 3/2 MainFrame_setTouchPoint @0x6e0f4 keeps the point latched for the
        // render that reaches step 1 (SysMenu_Render @0x5700c runs ProcessSave
        // @0x5703c BEFORE the scan @0x571b0).
        const saveState = rop3Host.saves.status?.().quickSaveState;
        const r = saveState === 0 && rop3Host.saves.saveStep === 1
          ? { consumed: true, closed: rop3SysActivate(leaf.cursor ?? 0) !== 'none' }
          : rop3Host.saves.tap();
        const v = `quicksave:${r?.closed === true ? 'ok-close' : (r?.consumed === true ? `ok-hold:${r.step}` : 'none')}`;
        canvas.dataset.rop3SoftkeyTap = `${lx},${ly}:${v}`;
        return v;
      }
      // [S08-V01-STALE-ACT] Every press supersedes a retained manual-save
      // point (stuOnEvent @0x8fc5c overwrites the live act on every press):
      // void the older snapshot so the touch is consumed once.
      if (typeof rop3Host !== 'undefined') rop3Host?.saves?.supersedePendingTouch?.();
      if (isMovingPaperMot(leaf.paper?.paperMot)) return 'paper-moving';
      if (leaf.subLeaf) return rop3SysSubLeafTap(leaf, lx, ly);
      // ORIGINAL-BUG P3-S15-R2-05: MainMenu_loadRes @0x71280-0x71298 loaded
      // td/T_D_MM and GameMenu_LeftRight/GameMenu_select @0x55cac open SysMenu
      // without reloading a touch bank; SysMenu_OnMsgOpen @0x5565c-@0x55670
      // sets/attaches pages 0x14/0x15 in that SAME bank. The out-of-game
      // System sheet therefore scans the title T_D_MM rects, not T_D_GM.
      const { act } = rop3LeafBankAct('sys', lx, ly, 'td/T_D_MM');
      if (act === -1) {
        canvas.dataset.rop3MenuKey = 'leaf:sys:miss';
        return 'miss';
      }
      if (act === 15004) {
        return rop3DetailMenuClose('leaf:sys:close');
      }
      if (act >= 15000 && act <= 15003) {
        const tab = act - 15000;
        return rop3PreGameSelectTab(tab, `tap:${act}`);
      }
      if (act >= 15005 && act <= 15008) {
        const r = act - 15005;
        if (r !== (leaf.cursor ?? 0)) {
          leaf.cursor = r;
          leaf.cm = { action: 0, cell: 0 };
          canvas.dataset.rop3MenuKey = `leaf:sys:cursor:${r}`;
          return `cursor:${r}`;
        }
        return rop3SysActivate(r);
      }
      canvas.dataset.rop3MenuKey = `leaf:sys:act:${act}`;
      return `act:${act}`;
    }

    function rop3MaybeModalPreGameSysKey(mapped) {
      if (!rop3Host.saves?.quickSavePopup || rop3Host.saves.quickSavePopup.deferred) return null;
      if (typeof rop3PatchEnabled !== 'function' || !rop3PatchEnabled('ROP3-B04', 'rop3PreGameSysKey', { mapped })) return null;
      return rop3HandleModalManualSaveKey(mapped);
    }
    function rop3HandleModalManualSaveKey(mapped) {
      const step = rop3Host.saves?.saveStep ?? 0;
      if (step === 3 || step === 2) return `quicksave:modal-busy:${step}`;
      if (mapped === 'OK' || mapped === 'Enter' || mapped === 'CLR' || mapped === 'Escape') {
        const r = rop3Host.saves.handleKey('OK');
        return `quicksave:modal-close:${r?.closed === true ? 'ok' : step}`;
      }
      return `quicksave:modal-hold:${step}`;
    }
    /** A retained manual tap is the -5 from SysMenu_checkTouchPoint @0x55e14,
     *  consumed after SysMenu_ProcessSave @0x5703c. SysMenu_KeyPressed loads
     *  the current row: Save closes the notice, Help (@0x567b8) opens and
     *  leaves _iSaveStep at 1. */
    function rop3BindManualSaveTouch() {
      const machine = rop3Host?.saves?.quickSave;
      if (!machine) return;
      machine.onManualRetain = () => {
        const leaf = rop3Shell.leaf;
        if (leaf && leaf.kind === 'sys' && !leaf.subLeaf) {
          rop3SysActivate(leaf.cursor ?? 0);
          const step = rop3Host.saves.saveStep;
          return { closed: step === 0 || !rop3Host.saves.quickSavePopup, step };
        }
        // SysMenu_checkTouchPoint @0x55cf8 (-5 -> SysMenu_select @0x5674c) only
        // runs from SysMenu_Render @0x5700c. With another owner on the frame
        // that -5 does not exist, so a retained manual point must never fall
        // back to the System OK and close the parked notice (it is cleared
        // when the active owner dispatches its own touch instead).
        return { closed: false, step: rop3Host.saves.saveStep };
      };
    }

    /* ---------------- [SB-19] P3-C28/C29 front surfaces + NetMenu (D1 local service) ---------------- */
    function rop3OpenFront(target, { full = 1 } = {}) {
      if (rop3GameStarted) return 'front:in-game'; // every front surface is out of game
      rop3Shell.front = { from: null, returnLeaf: null };
      const r = rop3Host.front.open(target, full);
      canvas.dataset.rop3MenuKey = `front:${target}:open`;
      return r;
    }
    function rop3OpenFrontNet({ conn, init, state }) { // OptMainMenu_select row 4 @0x55788-@0x55798
      rop3Shell.front = { from: 'optmain', returnLeaf: rop3Shell.titleLeaf };
      rop3Shell.titleLeaf = null;
      canvas.dataset.rop3TitleLeaf = 'closed';
      rop3Host.front.enterNet({ conn, init, state });
      canvas.dataset.rop3OptNet = `conn${conn}:state${state}`;
      return 'title-opt:net';
    }
    function rop3SyncSurveyCashSave() {
      const sv = rop3Host?.net?.globals?.svAnswers;
      if (!Array.isArray(sv) || typeof rop3Host?.saves?.loadCashData !== 'function') return;
      const cur = rop3Host.saves.loadCashData();
      const same = Array.isArray(cur?.svAnswers) && cur.svAnswers.length === sv.length
        && cur.svAnswers.every((v, i) => v === sv[i]);
      if (!same && typeof rop3Host.saves.saveCashData === 'function') {
        rop3Host.saves.saveCashData({ cash: cur.cash, collItem: cur.collItem, svAnswers: sv });
      }
    }
    function rop3CloseFront(to, arg = 0) {
      rop3SyncSurveyCashSave();
      const fr = rop3Shell.front;
      rop3Shell.front = null;
      canvas.dataset.rop3MenuKey = `front:exit:${to}:${arg}`;
      if (to === 'startmenu') { rop3Host.title.returnToStartMenu(); return; }
      if (to === 'optmain' && fr?.returnLeaf?.kind === 'opt') { rop3Shell.titleLeaf = fr.returnLeaf; canvas.dataset.rop3TitleLeaf = 'opt'; rop3TitleLeafPendingTap = null; (() => { if (typeof restoreCloseFrontBgm === 'function') restoreCloseFrontBgm(); })(); rop3TitleOptExec(rop3OptOpenMain(fr.returnLeaf.st, false), 'net-back'); return; } // NetMenu_dspClear @0x82468 -> OptMainMenu_OnMsgOpen(0)
      if (to === 'exit') canvas.dataset.rop3NetExit = String(arg); // MC_knlExit(0x1b): a browser cannot exit; the main menu stands in (unreachable offline: DSP success only)
      rop3Host.title.returnToMainMenu({ full: to === 'exit' ? 1 : (arg | 0) });
    }
    let rop3FrontPending = null;
    async function rop3FrontSlice() {
      if (!rop3Shell.front) return;
      if (rop3FrontPending) return rop3FrontPending;
      const plan = rop3Host.front.frame();
      if (!plan) return;
      let mainSel = 0;
      try { mainSel = rop3Host.title.status()?.menuSel ?? 0; } catch { mainSel = 0; }
      rop3FrontPending = (async () => {
        try {
          const frontOwner = rop3Shell.front;
          const r = await rop3.paintFrontFrame({
            describe: plan.describe, mode: plan.mode, text: rop3NotebookTextOf, cat: rop3Catalogs, mainSel,
            // CollMain_loadRes @0x8dc98 is synchronous in CashMain_OnMsgOpen @0x6fbfc,
            // before the element install @0x6fc8c. The arrow is read only by the
            // painter, after describe, so a mock front without frameToken stays at 0.
            ownerToken: () => (rop3Shell.front === frontOwner
              ? (typeof rop3Host.front.frameToken === 'function' ? rop3Host.front.frameToken() : 0)
              : null),
          });
          if (!r?.dropped) canvas.dataset.rop3FrontPaint = `${plan.surface}:${r?.paperMot}`;
        } catch (error) {
          canvas.dataset.rop3FrontError = String(error?.message ?? error);
        } finally {
          rop3FrontPending = null;
        }
      })();
      return rop3FrontPending;
    }

    function rop3CollectionTitleFor(view, cursor, ids = null) {
      if (view === 'ending') return rop3ShellCatalog(getEndTitle, cursor);
      if (view === 'CharMenu') return rop3ShellCatalog(getCharName, cursor);
      if (view === 'KeywordMenu') {
        const id = Array.isArray(ids) ? ids[cursor] : cursor;
        if (id === undefined) return null;
        const sw = rop3SafeSwitch(() => getSwitchKeywordRop3(rop3.session.game, id));
        if (sw !== null && sw < 2) return null;
        return rop3ShellCatalog(getKeywordSubect, id);
      }
      if (view === 'MissionMenu') return rop3ShellCatalog(getMissionTitle, cursor);
      return null;
    }
    /** The active element's attached touch page (the one checkTouchPoint
     *  scans). Kept next to the OnMsgOpen arms so a pending pointer act can be
     *  bound to the page it was resolved against. */
    function rop3CollTouchPage(cs) {
      return { main: 9, CharMenu: cs.charTouchPage ?? 0x10, charinfo: 0x12, chardsc: 0x13, KeywordMenu: 0xa,
        keyworddsc: cs.kdscTouchPage ?? 0xb, MissionMenu: 0xf, ending: 0xd, enddsc: 0xe }[cs.view];
    }
    /** A browser pointer event lands between frames: stuOnEvent resolves the
     *  act from the attached pages at event time (@0x8fc5c stores the zone act
     *  at stu_info+0x10), and every element/page reset invalidates it
     *  (MainFrame_initTouchPoint @0x6e1d8 -> stuInitActCode @0x8fe18). Queue
     *  the point with its originating view + page; a reset before the frame
     *  tail drops it. */
    let rop3CollTapPending = null;
    /** The OnMsgOpen arms the collection leaves make out of game. */
    function rop3CollSetView(view, fresh = true, keepTap = false) {
      rop3CollHold = null;
      if (!keepTap) rop3CollTapPending = null; // stuSetPage / initTouchPoint: the old act is dead
      const cs = rop3Shell.collection;
      const g = rop3.session.game;
      const kc = rop3NbKwCtx();
      if (view === 'main') nbCollOpen(cs.coll, false, null); // CollMain_OnMsgOpen(0)
      else if (view === 'CharMenu') {
        if (fresh) {
          const { ids } = nbCountEnableChar(1, { inGame: false, getListUpChar: rop3CollListUp });
          cs.char = nbCharOpen({ ids, inGame: false });
        } else nbChangeCmEff(cs.char.cm, 0, 5);
        // CharMenu_OnMsgOpen @0x34110-@0x34144: the collection page is
        // stuSetPage(0x10) or 0x11 from the cursor AT OPEN; keyboard moves
        // never re-run it (the stale touch page is reproduced).
        // ORIGINAL-BUG P3-S12-06: native keyboard paging leaves the 0x10/0x11 touch page stale (only OnMsgOpen / the touch paging arms move it)
        cs.charTouchPage = cs.char.mm.cur >= cs.char.mm.perPage ? 0x11 : 0x10;
      } else if (view === 'charinfo') {
        if (fresh) {
          cs.info = nbCharInfoOpen({ ch: cs.char.ids[cs.char.mm.cur] ?? 0, getSwitchProfile: rop3NbProfile });
          cs.info.cm = cs.char.cm;
        }
        nbChangeCmEff(cs.char.cm, 0, 7);
      } else if (view === 'chardsc') {
        const d = nbCharDscSelect({ info: cs.info, idx: cs.info.mm.cur, inGame: false, lineCount: rop3NbLineCount, scrollMode: rop3OptionCells()[7] === 1 ? 1 : 0, lcd: ROP3_COLL_LCD, getSwitchProfile: rop3NbProfile });
        if (d.read !== null && d.read <= 0x63) { try { setSwitchProfileRop3(g, d.read, 3); } catch { /* bank absent */ } }
        cs.dsc = d;
      } else if (view === 'KeywordMenu') {
        if (fresh) cs.kw = nbKeywordOpen({ inGame: false, ...kc });
        else { nbChangeCmEff(cs.kw.cm, 0, 9); nbChangeCmEff(cs.kw.cm, 1, 7); }
        // the list's tab + total mirror (setMenu(3, 7, getCountAllKeywordType) @0x6c564)
        canvas.dataset.rop3CollectionAct = `KeywordMenu:tab:${cs.kw.cat}:total:${cs.kw.ids.length}`;
      } else if (view === 'keyworddsc') {
        cs.kdsc = rop3CollKwDsc(cs, null);
        nbChangeCmEff(cs.kw.cm, 0, 7);
        cs.imgShown = false;
        cs.kdscTouchPage = 0xb;
      } else if (view === 'MissionMenu') {
        cs.mission = nbMissionOpen({ getSwitch: (i) => rop3SafeSwitch(() => getSwitchMissionRop3(g, i)) ?? 0, inGame: false });
      } else if (view === 'ending') {
        cs.end = nbEndingOpen(cs.end ?? {}, fresh);
      } else if (view === 'enddsc') {
        nbChangeCmEff(cs.end.cm, 1, 7);
        cs.end.pt = rop3CollEndDsc(cs, cs.end.mm.cur, null);
      }
      cs.view = view;
      cs.gen = (cs.gen | 0) + 1; // [P3-S21-13] invalidate any in-flight view paint
      rop3CollPublish();
      return `collection:${view}:open`;
    }
    function rop3CollKwDsc(cs, prevPt) {
      const kc = rop3NbKwCtx();
      const d = nbKeywordDscSelect({
        kw: cs.kw, idx: cs.kw.mm.cur, inGame: false, getSwitchKeyword: kc.getSwitchKeyword, lineCount: rop3NbLineCount,
        imgOf: (id) => { try { return rop3CatNs.getKeywordImgIdx(rop3Catalogs, id); } catch { return -1; } },
        scrollMode: rop3OptionCells()[7] === 1 ? 1 : 0, lcd: ROP3_COLL_LCD, prevPt,
      });
      if (d.read !== null) { try { setSwitchKeywordRop3(rop3.session.game, d.read, 3); } catch { /* bank absent */ } }
      return d;
    }
    function rop3CollEndOn(i) {
      const p = rop3.session.profile ?? {};
      return ((p.endings?.[(i & 0xff) >> 3] ?? 0) >> (i & 7)) & 1;
    }
    function rop3CollEndDsc(cs, idx, prevPt) {
      return nbEndDscSelect({ idx, getSwitchEnd: rop3CollEndOn, lineCount: rop3NbLineCount, scrollMode: rop3OptionCells()[7] === 1 ? 1 : 0, lcd: ROP3_COLL_LCD, prevPt });
    }
    let rop3CollHold = null;
    function rop3CollHoldStep(nowMs) {
      const hold = rop3CollHold;
      const cs = rop3Shell.collection;
      if (!hold) return;
      if (!cs || cs.view !== hold.view) { rop3CollHold = null; return; }
      if (hold.view === 'KeywordMenu' && cs.kw) {
        if (hold.pending || hold.action) {
          const k = hold.key;
          rop3CollHold = null;
          if (k === -16 || hold.action === 'close') rop3CollSetView('main');
          else if (((k === -5 || k === 0x35) && cs.kw.mm.count > 0) || hold.action === 'dsc') rop3CollSetView('keyworddsc');
          rop3CollPublish();
          return;
        }
        const prevCur = cs.kw.mm.cur;
        const latch = nbKeywordHoldFrame(cs.kw, hold, nowMs);
        if (latch && latch.action) {
          // KeywordMenu_KeyProc @0x6cdfc: CLR 0x6cff0 -> back to the collection
          // strip; OK 0x6cf6c -> KeywordDscMenu_OnMsgOpen. The key clears.
          rop3CollHold = null;
          if (latch.action === 'close') rop3CollSetView('main');
          else if (latch.action === 'dsc') rop3CollSetView('keyworddsc');
          return;
        }
        if (cs.kw.mm.cur !== prevCur) {
          canvas.dataset.rop3CollectionAct = `KeywordMenu:cursor:${cs.kw.mm.cur}`;
        }
        rop3CollHold = latch ? hold : null;
        rop3CollPublish();
      }
    }
    function rop3CollKeyRelease() {
      rop3CollHold = null;
      // ORIGINAL-BUG P3-S22-R2-10: KeywordMenu_KeyReleased @0x6b824 clears
      // the shared stu act (stuInitActCode @0x8fe18) of a queued second contact.
      (() => { if (typeof clearCollPendingOnRelease === 'function') clearCollPendingOnRelease(); else if (typeof rop3Shell !== 'undefined' && rop3Shell?.collection?.view === 'KeywordMenu' && typeof rop3CollTapPending !== 'undefined') rop3CollTapPending = null; })();
    }
    /** One native key into the active collection element. */
    function rop3CollKey(key, via) {
      const cs = rop3Shell.collection;
      const d = canvas.dataset;
      if (!cs) return 'none';
      if (rop3CollHold && cs.view === 'KeywordMenu') { d.rop3MenuKey = `collection:${cs.view}:${via}:latched`; return 'latched'; }
      const paperMoving = isMovingPaperMot(rop3.startPaperMot?.() ?? 0x11); // the start menu's paper (GameMenu_isMovingPaperMot)
      let out = 'none';
      const v = cs.view;
      if (v === 'main') {
        out = nbCollKey(cs.coll, key, { paperMoving });
        if (out === 'select') {
          const view = ROP3_COLL_VIEWS[cs.coll.mm.cur];
          d.rop3CollectionAct = `key:-5:${15001 + cs.coll.mm.cur}`;
          rop3CollSetView(view, true);
        } else if (out === 'close') return rop3CloseCollection(`collection:${via}:close`);
        else if (out === 'move') d.rop3CollectionAct = `move:${15001 + cs.coll.mm.cur}`;
      } else if (v === 'CharMenu') {
        out = nbCharKey(cs.char, key, { paperMoving });
        (() => (typeof syncRoP3CharTouchPage === 'function' ? syncRoP3CharTouchPage(null, cs, typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null, out) : false))();
        if (out === 'move') d.rop3CollectionAct = `CharMenu:cursor:${cs.char.mm.cur}`;
        if (out === 'close') rop3CollSetView('main');
        if (out === 'info') rop3CollSetView('charinfo', true);
      } else if (v === 'charinfo') {
        out = nbCharInfoKey(cs.info, key, { paperMoving });
        if (out === 'back') rop3CollSetView('CharMenu', false);
        if (out === 'dsc') rop3CollSetView('chardsc');
      } else if (v === 'chardsc') {
        out = nbCharDscKey(cs.info, cs.dsc.pt, key, { paperMoving });
        if (out === 'back') rop3CollSetView('charinfo', false);
        if (out === 'leftright') rop3CollSetView('chardsc', false, true);
      } else if (v === 'KeywordMenu') {
        const isDir = key === -1 || key === -2 || key === -3 || key === -4
          || key === 0x32 || key === 0x34 || key === 0x36 || key === 0x38;
        if (isDir) {
          out = nbKeywordKey(cs.kw, key, { paperMoving });
          if (out === 'move') d.rop3CollectionAct = `KeywordMenu:cursor:${cs.kw.mm.cur}`;
          if (out !== 'swallow') {
            // KeywordMenu_KeyPressed stamps the SAME MC_knlCurrentTime the
            // KeywordMenu_KeyProc hold frame compares against (> 500 ms): the
            // collection slice samples rop3WallNow, so the latch must too.
            const latch = nbKeywordLatchAfterPress(cs.kw, key, typeof rop3WallNow === 'function' ? rop3WallNow() : performance.now());
            rop3CollHold = latch ? { ...latch, view: 'KeywordMenu' } : null;
          }
        } else {
          // S07-R2-07 / S12-06 / S22-09: KeywordMenu_KeyPressed @0x6b958 stores EVERY
          // admitted code (_iKeyCode @0x6b9a0) before its switch, independent of _bInGame.
          // OK/CLR/1/3 are handled by KeywordMenu_KeyProc @0x6cdfc; unhandled
          // codes are cleared at 0x6cf88.
          if (paperMoving) {
            out = 'swallow';
          } else {
            rop3CollHold = {
              key,
              t0: typeof rop3WallNow === 'function' ? rop3WallNow() : performance.now(),
              view: 'KeywordMenu',
              pending: true,
            };
            out = 'queued';
          }
        }
      } else if (v === 'keyworddsc') {
        const kc = rop3NbKwCtx();
        out = nbKeywordDscKey(cs.kw, cs.kdsc, key, { paperMoving, imgShown: cs.imgShown, getSwitchKeyword: kc.getSwitchKeyword });
        (() => (typeof syncRoP3KdscTouchPage === 'function' ? syncRoP3KdscTouchPage(null, cs, typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null, out) : false))();
        // ORIGINAL-BUG P3-S12-15: native KeywordDscMenu_KeyPressed never resets the touch page when keyboard CLR or '0' hides the close-up illustration
        if (out === 'imgclose') cs.imgShown = false;
        if (out === 'img') cs.imgShown = true;
        if (out === 'back') rop3CollSetView('KeywordMenu', false);
        if (out === 'leftright') cs.kdsc = rop3CollKwDsc(cs, cs.kdsc.pt);
      } else if (v === 'MissionMenu') {
        out = nbMissionKey(cs.mission, key, { inGame: false, paperMoving });
        if (out === 'close') rop3CollSetView('main');
      } else if (v === 'ending') {
        out = nbEndingKey(cs.end, key, { paperMoving });
        if (out === 'back') rop3CollSetView('main');
        if (out === 'detail') rop3CollSetView('enddsc');
        if (out === 'move') d.rop3CollectionAct = `gallery:${cs.end.mm.cur}`;
      } else if (v === 'enddsc') {
        out = nbEndDscKey(cs.end, key, { paperMoving, reselect: (i) => { cs.end.pt = rop3CollEndDsc(cs, i, cs.end.pt); } });
        if (out === 'back') rop3CollSetView('ending', false);
      }
      d.rop3MenuKey = `collection:${v}:${via}:${out}`;
      rop3CollPublish();
      return out;
    }
    /** One collection tap: the active element's checkTouchPoint over its
     *  T_D_MM page (Render runs it after the paper gate). */
    function handleRoP3CollectionTap(lx, ly) {
      const cs = rop3Shell.collection;
      if (!cs) return 'none';
      // CharMenu_Render @0x33f34 draws first (drawBg @0x33fbc) and calls
      // checkTouchPoint only at @0x33fec; every collection Render does the
      // same. A browser pointer event lands BETWEEN frames, so the native
      // transition must run only after the frame that drew the pre-touch
      // state: queue it and let rop3CollectionSlice apply it after its paint.
      rop3CollTapPending = { cs, lx, ly, view: cs.view, page: rop3CollTouchPage(cs) };
      return 'queued';
    }
    function handleRoP3CollectionTapNow(lx, ly) {
      const cs = rop3Shell.collection;
      const d = canvas.dataset;
      if (!cs) return 'none';
      const v = cs.view;
      const page = rop3CollTouchPage(cs);
      const act = rop3BankAct('td/T_D_MM', page, lx, ly);
      if (act === -1) return 'miss';
      let out;
      if (v === 'main') {
        out = nbCollTap(cs.coll, act);
        if (out.kind === 'cursor') d.rop3CollectionAct = `move:${act}`;
      } else if (v === 'CharMenu') {
        out = nbCharTap(cs.char, act);
        if (out.kind === 'cursor') {
          d.rop3CollectionAct = `CharMenu:cursor:${cs.char.mm.cur}`;
          // CharMenu_checkTouchPoint @0x33c0c, out-of-game arms: next 15008 ->
          // stuSetPage(0x11) @0x33e0c, previous 15009 -> stuSetPage(0x10) @0x33d30.
          if (act === 15008) cs.charTouchPage = 0x11;
          else if (act === 15009) cs.charTouchPage = 0x10;
        }
      }
      else if (v === 'charinfo') out = nbCharInfoTap(cs.info, act, false);
      else if (v === 'chardsc') out = nbCharDscTap(act, false);
      else if (v === 'KeywordMenu') {
        out = nbKeywordTap(cs.kw, act, rop3NbKwCtx());
        if (out.kind === 'cursor') d.rop3CollectionAct = `KeywordMenu:cursor:${cs.kw.mm.cur}`;
        if (out.kind === 'category') d.rop3CollectionAct = `KeywordMenu:tab:${cs.kw.cat}:total:${cs.kw.ids.length}`;
      }
      else if (v === 'keyworddsc') out = nbKeywordDscTap(act, false);
      else if (v === 'MissionMenu') out = nbMissionTap(cs.mission, act);
      else if (v === 'ending') {
        out = nbEndingTap(cs.end, act);
        if (out.kind === 'cursor') d.rop3CollectionAct = `gallery:${out.idx}`;
      } else out = nbEndDscTap(act);
      rop3CollPublish();
      if (out.kind === 'key') {
        if (v === 'KeywordMenu' && out.key === -16) return `${v}:${rop3CollSetView('main')}`; // KeywordMenu_KeyClear
        const r = `${v}:${rop3CollKey(out.key, `tap:${act}`)}`;
        if (v === 'keyworddsc') {
          // KeywordDscMenu_checkTouchPoint @0x6ab08: page 0xc only on the
          // out-of-game touch-open (@0x6ac18/0x6ac34), 0xb restored by the
          // outside-image arm only while stuGetPage() is still 0xc (@0x6ab7c).
          if (act === 15003 && cs.imgShown) cs.kdscTouchPage = 0xc;
          else if (act === 15000 && !cs.imgShown && cs.view === 'keyworddsc' && cs.kdscTouchPage === 0xc) cs.kdscTouchPage = 0xb;
        }
        return r;
      }
      d.rop3MenuKey = `collection:${v}:tap:${act}:${out.kind}`;
      return `${v}:${out.kind}`;
    }
    let rop3CollPending = null;
    /** CollMain_Proc @0x8da30 (the hub's per-frame proc) — the reward /
     *  save popups — then one native frame of the active element. */
    async function rop3CollectionSlice() {
      const cs = rop3Shell.collection;
      if (!cs) return;
      if (rop3CollPending) return rop3CollPending;
      if (typeof rop3CollHoldStep === 'function') rop3CollHoldStep(typeof rop3WallNow === 'function' ? rop3WallNow() : performance.now());
      const g = rop3.session.game;
      if (cs.view === 'main') {
        const effects = nbCollProc(cs.coll, { haveItem: (id) => cs.bag.includes(id), bagCount: cs.bag.filter((x) => x >= 0).length, policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() });
        for (const [k, x] of effects) {
          if (k === 'item') {
            if (cs.bag.length < 16) cs.bag.push(x & 0xff); // Item_insertItem @0x69510
            if (rop3.session?.game) rop3.session.game.itemSlots = [...cs.bag];
          }
          else if (k === 'mission') { try { setMissionSwitchRoP3(g, x, 1); } catch { /* bank absent */ } }
          else if (k === 'collItem') cs.cashRec.collItem[x] = 1;
          else if (k === 'cash') {
            // GameData_setCashSwitch(k, 2) @0x4f1a4: slot k, and 3 + 4 for k 1..2
            cs.cashRec.cash[x] = 2;
            if (x === 1 || x === 2) { cs.cashRec.cash[3] = 2; cs.cashRec.cash[4] = 2; }
          } else if (k === 'save') { // GameData_saveType(2) @0x4f168: saveCashData + saveItemData + saveKGameData
            try { rop3Host.saves.saveCollectionReward({ itemSlots: cs.bag, cash: cs.cashRec.cash, collItem: cs.cashRec.collItem }); } catch { /* storage best-effort */ }
          }
        }
        if (effects.length) { canvas.dataset.rop3CollectionProc = JSON.stringify(effects); rop3CollPublish(); }
      }
      const v = cs.view;
      const kc = rop3NbKwCtx();
      const charCh = cs.char ? cs.char.ids[cs.char.mm.cur] ?? 0 : 0;
      const info = (ch) => { try { return { sex: rop3CatNs.getCharSex(rop3Catalogs, ch), age: rop3CatNs.getCharAge(rop3Catalogs, ch), height: rop3CatNs.getCharHeight(rop3Catalogs, ch) }; } catch { return { sex: 0, age: 0, height: 0 }; } };
      const c = cs.coll;
      let charSprite = null;
      let describe;
      if (v === 'main') describe = ({ paperMot, maxFrame, lcd, gui16 }) => describeRoP3CollMainNative({ coll: c, paperMot, textOf: rop3NotebookTextOf, maxFrame, lcd, gui16 });
      else if (v === 'CharMenu') {
        charSprite = cs.char.ids.length ? rop3CollCharSprite(charCh) : null;
        describe = ({ paperMot, maxFrame, lcd }) => describeRoP3CharMenuNative({ st: cs.char, inGame: false, paperMot, getSwitchChar: rop3CollListUp, notShow: rop3NbNotShow, charCnt: c.cnt.char, maxFrame, lcd });
      } else if (v === 'charinfo') {
        charSprite = rop3CollCharSprite(charCh);
        describe = ({ paperMot, maxFrame, lcd }) => describeRoP3CharInfoNative({ st: cs.info, inGame: false, paperMot, charCh, getSwitchChar: rop3CollListUp, getSwitchProfile: rop3NbProfile, notShow: rop3NbNotShow, info, textWidth: rop3NbTextWidth, textOf: rop3NotebookTextOf, maxFrame, lcd });
      } else if (v === 'chardsc') describe = ({ paperMot, lcd }) => describeRoP3CharDscNative({ info: cs.info, dsc: cs.dsc, inGame: false, paperMot, textWidth: rop3NbTextWidth, lcd });
      else if (v === 'KeywordMenu') {
        describe = ({ paperMot, maxFrame, lcd }) => describeRoP3KeywordNative({
          st: cs.kw, inGame: false, paperMot, lcd, policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))(), getSwitchKeyword: kc.getSwitchKeyword, keyCnt: c.cnt.key,
          roomOf: (id) => { try { return rop3CatNs.getKeywordRoomIdx(rop3Catalogs, id); } catch { return -1; } },
          charOf: (id) => { try { return rop3CatNs.getKeywordGetChar(rop3Catalogs, id); } catch { return 0; } },
          // [P3-C31] KeywordMenu_drawIcon @0x6bba8 / drawBg @0x6c3b8: ldrsb [_iMiniMapIdx]
          miniMapIdx: rop3MiniMapIdxS8(g), textWidth: rop3NbTextWidth, textOf: rop3NotebookTextOf, textLen: rop3NbTextLen, maxFrame,
        });
      } else if (v === 'keyworddsc') {
        describe = ({ paperMot, maxFrame, lcd }) => describeRoP3KeywordDscNative({ kw: cs.kw, dsc: cs.kdsc, inGame: false, paperMot, imgShown: cs.imgShown, getSwitchKeyword: kc.getSwitchKeyword, textWidth: rop3NbTextWidth, textLen: rop3NbTextLen, maxFrame, lcd });
      } else if (v === 'MissionMenu') {
        describe = ({ paperMot, maxFrame, lcd }) => describeRoP3MissionNative({ st: cs.mission, inGame: false, paperMot, getSwitch: (i) => rop3SafeSwitch(() => getSwitchMissionRop3(g, i)) ?? 0, maxFrame, lcd });
      } else if (v === 'ending') {
        describe = ({ paperMot, maxFrame, lcd }) => describeRoP3EndingNative({ st: cs.end, paperMot, getSwitchEnd: rop3CollEndOn, endCnt: c.cnt.end, section: (i) => rop3SafeSwitch(() => getEndSection(rop3Catalogs, i)) ?? 0, textOf: rop3NotebookTextOf, textWidth: rop3NbTextWidth, maxFrame, lcd });
      } else {
        describe = ({ paperMot, maxFrame, lcd }) => describeRoP3EndDscNative({ st: cs.end, paperMot, getSwitchEnd: rop3CollEndOn, textOf: rop3NotebookTextOf, textWidth: rop3NbTextWidth, maxFrame, lcd });
      }
      let mainSel = 0;
      try { mainSel = rop3Host.title.status?.()?.menuSel ?? 0; } catch { mainSel = 0; }
      const gen = cs.gen | 0;
      if (typeof rop3OwnerPaintStart === 'function') rop3OwnerPaintStart();
      rop3CollPending = (async () => {
        try {
          const trackCollPaint = typeof rop3TrackActivePaint === 'function' ? rop3TrackActivePaint : (p) => p;
          const paintPromise = rop3.paintCollectionFrame({
            describe, text: rop3NotebookTextOf, cat: rop3Catalogs, mainSel, charSprite,
            closeUp: v === 'keyworddsc' && cs.imgShown ? cs.kdsc.img : null,
            // [P3-S21-13] the frame is retired if the collection closed or changed
            // view while its art/icon promises were still pending.
            isCurrent: () => rop3Shell.collection === cs && (cs.gen | 0) === gen,
          });
          trackCollPaint(paintPromise);
          const r = await paintPromise;
          if (r?.retired) return;
          if (rop3Shell.collection === cs && (cs.gen | 0) === gen) {
            canvas.dataset.rop3CollectionPaint = `${cs.view}:${r?.paperMot}:${r?.calls?.length ?? 0}`;
            if (charSprite) canvas.dataset.rop3CollectionCharSprite = `${charSprite.spr}:${charSprite.img}`;
          }
        } catch (error) {
          canvas.dataset.rop3CollectionError = String(error?.message ?? error);
        } finally {
          rop3CollPending = null;
          if (typeof rop3OwnerPaintDone === 'function') rop3OwnerPaintDone();
          // Render's tail: the frame above drew the pre-touch state; the
          // queued checkTouchPoint transition runs now, so the NEXT 50 ms
          // frame is the first one to show it (@0x33fbc drawBg before
          // @0x33fec CharMenu_checkTouchPoint).
          const pending = typeof rop3CollTapPending !== 'undefined' ? rop3CollTapPending : null;
          if (typeof rop3CollTapPending !== 'undefined') rop3CollTapPending = null;
          if (pending && pending.cs === cs && rop3Shell.collection === cs && cs.view === pending.view
            && (typeof rop3CollTouchPage !== 'function' || rop3CollTouchPage(cs) === pending.page)
            && typeof handleRoP3CollectionTapNow === 'function') handleRoP3CollectionTapNow(pending.lx, pending.ly);
        }
      })();
      return rop3CollPending;
    }

    // ============================ ctx.session seam ============================
    // EVERY call into the live VM goes through this ONE object. A method the
    // refactor has not exposed throws a greppable `rop3 host seam MISSING`.
    const rop3Session = {
      // ---- title seam (host-side actions) ----
      titleActivate(target) {
        // Start-menu row 0 has no save -> StartMenu_select's direct path
        // (GameData_loadDataType + LoadFrame_setLoadWhat(3)) calls straight in;
        // with a save the same row confirms, then answers 'yes'.
        if (target === 'new-game' || target === 'confirm:newGame:yes') { void startRoP3Run('new'); return; }
        if (target === 'confirm:continue:yes') { void startRoP3Run('continue'); return; }
        // [P3-C26] RestartQ_KeyPressed 예 @0x8f2dc/@0x8f2e0 and GameInit_KeyPressed 예 @0x8f1d8/@0x8f1dc run
        // GameData_loadDataType(2|3) — the reset and every write — BEFORE RestartSaved_OnMsgOpen @0x8f2e8 /
        // InitComp_OnMsgOpen @0x8f1e4 open the result card; the card key (@0x8e380/@0x8e348) is lw3 only.
        if (target === 'confirm:restart:save' || target === 'confirm:gameinit:save') {
          if (rop3GameStarted || rop3StartInFlight) throw new Error('rop3 title: a run is already starting');
          rop3RunDriver.prepare(target === 'confirm:restart:save' ? 'restart' : 'gameinit');
          return;
        }
        if (target === 'confirm:restart:yes') { void startRoP3Run('restart'); return; }
        // InitComp key -> LoadFrame lw3 (loadDataType(3) already ran at the 예 answer)
        if (target === 'confirm:gameinit:yes') { void startRoP3Run('gameinit'); return; }
        if (String(target).startsWith('confirm:')) return; // ':no' answers stay on the start menu
        if (target === 'collection') { rop3OpenCollection(); return; } // CollMain_OnMsgOpen (T_D_MM page 9)
        // [P3-C27] MainMenu_selMain row 1 @0x70f90 (HelpMenu_OnMsgOpen(1)) / row 2 @0x70f98 (OptMainMenu_OnMsgOpen(1)).
        if (target === 'help' || target === 'optmain') { rop3OpenTitleLeaf(target === 'help' ? 'help' : 'opt'); return; }
        // [SB-19] MainMenu rows 3/4, StartMenu row 3 and the 0x23 survey key open the front surfaces.
        if (target === 'inquiry' || target === 'comm' || target === 'surveymain' || target === 'cash') { rop3OpenFront(target); return; }
        if (target === 'exit') {
          // QuitMenu_KeyPressed @0x71488: 아니오 이외의 OK -> MC_knlExit(0x1b).
          rop3ExitSession({
            canvas,
            rop3Host,
            stopPump: () => {
              if (rop3PumpRaf) {
                if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rop3PumpRaf);
                rop3PumpRaf = 0;
              }
            },
          });
          return;
        }
        throw new Error(`rop3 host seam MISSING: title action "${String(target)}" has no wired surface`);
      },
      titleHasSave() { return rop3Host.saves.hasRunSave(); },
      // [rop3-parity-lifecycle] StartMenu_initVal @0x8eed8: with dg_u stored,
      // loadDGameData(0) + loadKGameData into RAM (the collection reads the
      // saved progress), _iMnMapFloor = MiniMap_getCurFloor(_iMiniMapIdx)
      // and _chTime = StartMenu_TimeToChar(_lPlayTime / 1000).
      titleStartMenuInit() {
        const peek = rop3Host.saves.peekStoredRun();
        rop3TitleRead.hasKg = peek.hasKg;
        if (!peek.hasDg) return;
        const g = rop3.session.game;
        try {
          if (peek.profile) applyProfileSave(g, rop3.session.profile, peek.profile, { full: true });
          importRoP3RunRecord({ run: peek.run }, { full: true, mode0: true });
          if (Number.isInteger(peek.run?.miniMapIdx)) g.miniMapIdx = peek.run.miniMapIdx & 0xff; // [P3-C31] StartMenu_initVal @0x8ef58 loadDGameData(0) -> @0x4dfac
          if (Number.isInteger(peek.run?.heroChar)) g.heroChar = peek.run.heroChar;
        } catch (error) { canvas.dataset.rop3SaveError = String(error?.message ?? error); }
        rop3TitleRead.floor = miniMapFloor(rop3MiniMapIdxS8(g)); // StartMenu_initVal @0x8ef68 ldrsb -> MiniMap_getCurFloor @0x8ef6c -> _iMnMapFloor @0x8ef80 (255 -> -1 -> floor 0)
        rop3TitleRead.timeText = rop3TimeToChar(g.playTimeMs);
      },
      titleReadData() {
        const g = rop3.session.game;
        return {
          hasKg: rop3TitleRead.hasKg,
          floor: rop3TitleRead.floor,
          roomTitle: rop3ShellCatalog(getRoP3RoomTitleNative, rop3MiniMapIdxS8(g)), // RestartMenu_drawReadData @0x8e78c ldrsb -> ItemData_getRoomTitle @0x8e798
          charName: rop3ShellCatalog(getCharName, g.heroChar),
          timeText: rop3TitleRead.timeText,
        };
      },
      titleOnPhase(phase, opts) {
        const prev = rop3TitleObserved;
        rop3TitleObserved = String(phase);
        canvas.dataset.rop3TitlePhase = String(phase);
        if (phase === 'title') { canvas.dataset.rop3State = 'title'; canvas.dataset.rop3VmState = 'title'; }
        if (opts?.deferAudio === true) {
          rop3PendingMainMenuAudio = true;
          return;
        }
        try {
          // Native Title_Render @0x3ff94 latches BGM play on the first non-splash title frame, not at mount.
          // rop3Host.audio title enter is fired when boot.paintTitle draws its first non-splash frame.
          // [P3-C49] MainMenu_OnMsgOpen(0) after a StartMenu cancel plays nothing (@0x71308): the
          // restore below already ran; every other menu entry is the nf3 load + SM_PlayBg arm.
          if (phase === 'menu' && prev !== 'start-cancel' && opts?.silent !== true) {
            rop3PendingMainMenuAudio = false;
            rop3Host.audio.handle({ type: 'menu', menu: 'main', phase: 'open' });
          }
          // [P3-C49] StartMenu_OnMsgOpen @0x8efd4: SM_ReleaseBgSnd on both arms (@0x8efec / @0x8f054).
          else if (phase === 'start') rop3Host.audio.handle({ type: 'menu', menu: 'start', phase: 'open' });
          // [P3-C49] StartMenu_KeyPressed -16: the loaded latch from the top (@0x8ee9c-@0x8eeb0).
          else if (phase === 'start-cancel') rop3Host.audio.handle({ type: 'menu', menu: 'start', phase: 'cancel' });
        } catch (error) {
          canvas.dataset.rop3AudioDrainError = String(error?.message ?? error);
        }
      },
      // [SB-12 hand-off] MainMenu_checkTouchPoint @0x70b70-@0x70b78 / StartMenu_checkTouchPoint @0x8eb74-@0x8eb7c:
      // a row MOVE by touch is SM_PlayEff(0, 0) (@0x8a4b8 -> PlayEffSound @0x8a4a0, no gate) — the reducer's
      // op-92 arm is that call (audio.js stays untouched: PB-A owns it).
      titleTouchSfx(id = 0) {
        try { rop3Host.audio.handle({ type: 'opcode', opcode: 92, operand: id & 0xff }); } catch (error) {
          canvas.dataset.rop3AudioDrainError = String(error?.message ?? error);
        }
      },
      // ---- [SB-19] front surfaces + NetMenu (createRoP3FrontAdapter) ----
      frontPaper() { return rop3.frontPaper({ skipAnim: () => rop3OptionCells()[8] === 1 }); },
      frontAudio(kind) { try { rop3Host.audio.handle({ type: 'menu', menu: 'front', phase: kind }); } catch (error) { canvas.dataset.rop3AudioDrainError = String(error?.message ?? error); } },
      frontExit(to, arg = 0) { rop3CloseFront(to, arg); },
      frontCashBank() { // CashMain_OnMsgOpen @0x6fbf4/@0x6fbf8: GameData_loadItemData + loadCashData (both arms)
        let cash = { cash: [0, 0, 0, 0, 0], collItem: [0, 0, 0, 0] };
        try { cash = rop3Host.saves.loadCashData(); } catch { /* fresh lanes */ }
        if (rop3Host?.net?.globals && Array.isArray(cash.svAnswers)) {
          rop3Host.net.globals.svAnswers = [...cash.svAnswers];
        }
        let itemSlots = [];
        try { itemSlots = [...(rop3Host.saves.peekStoredRun()?.item?.itemSlots ?? [])]; } catch { itemSlots = []; }
        if (rop3.session?.game) rop3.session.game.itemSlots = [...itemSlots];
        return { ...cash, itemSlots };
      },
      frontRankLoad() { // RankMain_OnMsgOpen(1) @0x6ffac: GameData_loadKGameData into RAM (the titleStartMenuInit pattern)
        const peek = rop3Host.saves.peekStoredRun();
        if (peek.profile) { try { applyProfileSave(rop3.session.game, rop3.session.profile, peek.profile, { full: true }); } catch (error) { canvas.dataset.rop3SaveError = String(error?.message ?? error); } }
      },
      frontRankLive() { // Network_setMyData inputs (RAM after loadKGameData)
        const p = projectProfileSave(rop3.session.game, rop3.session.profile); // compPercent recomputed = CollMain_checkCompPercent
        // GameFrame_getRankTimerLimit @0x4ffec: ldrb +0x4a == 0 -> 0x258; else SIGNED (0x927c0 - i64 +0x50) / 1000
        // (__aeabi_ldivmod 0x9ccc8 @0x50028, trunc toward zero), low word stored @0x7fbcc [R#16]
        const rank = p.rankFlag !== 0 ? (Math.trunc((600000 - p.rankFrameTimeMs) / 1000) | 0) : 600;
        return { playTimeMs: p.playTimeMs, clearCnt: p.clearCnt, percent: p.compPercent, rankTimer: rank, rankFlag: p.rankFlag, phone: '' };
      },
      frontKgExists() { try { return rop3Host.saves.peekStoredRun().hasKg === true; } catch { return false; } },
      frontMainSel() { try { return rop3Host.title.status()?.menuSel ?? 0; } catch { return 0; } },
      frontResetMainFrame() { rop3.resetMainFrame(); },
      netPurchaseBank() { return { itemSlots: rop3Host.front.cashBag() }; }, // the it_e bag CashMain loaded (saveType(1) source)
      // ---- saves seam ----
      saveGameState() {
        return {
          game: projectRoP3RunRecord(), // codec-shaped dg_u projection
          // Codec-shaped kg_h projection with LIVE bank values (never the
          // {version,endings,options} profile object: it shares no codec key
          // and encoded as 202 zero bytes — see projectProfileSave and
          // .analysis/packs23/rop3-save-fix.md). Fresh object per call, so the
          // adapter's applyLoad mutates a copy, never live state.
          profile: projectProfileSave(rop3.session.game, rop3.session.profile),
          item: { itemSlots: rop3.session.game.itemSlots },
        };
      },
      saveProfileState() { return rop3.session.exportProfile(); },
      installRunSave(decoded, options) {
        // [rop3-parity-lifecycle] mode 2 (@0x4e950) never lands on the saved
        // map: kg_h + the filtered bag install here, the run driver then runs
        // the map-0 opening (lw3 after initDGameData).
        if (options?.full === false) { importRoP3RunRecord(decoded, { full: false }); return; }
        // [P3-S21-10] GameData_loadDataType(1) @0x4e96c restores the records in
        // the key callback; the lw3 map load/PlaytimeStart/Render belongs to
        // the next timer frame (LoadFrame_setLoadWhat @0x6d750 installs only).
        importRoP3RunRecord(decoded, { full: true });
        return stageRoP3Opening({ decoded, options: options ?? {} });
      },
      // [P3-C35] loadDataType modes 0/3 @0x4e99c-@0x4e9a0: the fresh run opens with the
      // stored collection items (saves.freshRunBag), before writeFreshRun saves the trio.
      installFreshRunBag(slots) { rop3.session.game.itemSlots = Array.isArray(slots) ? [...slots] : []; },
      // ---- terminal (gameover/credits) blocking waits ----
      gameoverId() {
        if (rop3.session.wait !== 'gameover' || rop3.session.pendingRequest?.type !== 'gameover') return null;
        return rop3.session.pendingRequest.id;
      },
      gameoverWait() { return rop3.terminalWaits.gameover; },
      gameoverFlushEndings() {
        try { rop3Host.saves.saveProfile(rop3.session.exportProfile()); } catch (error) {
          canvas.dataset.rop3SaveError = String(error?.message ?? error);
        }
      },
      // [rop3-host-r4]
      /** Gameover collection save (native QuickSave_OnMsgOpen(1) ->
       *  SysMenu_ProcessSave step 2 -> GameData_saveType(3) @0x4f170): the
       *  kg_h-only write with compPercent recomputed (saves.flushCollectionSave
       *  preserves the live dg_u/it_e halves). D1 host feed line. */
      gameoverCollectionSave() {
        try { return rop3Host.saves.flushCollectionSave() === true; } catch (error) {
          canvas.dataset.rop3SaveError = String(error?.message ?? error);
          return false;
        }
      },
      gameoverResolve() { return rop3.session.resolveGameOver(); },
      creditsText() { return rop3Content?.textBanks?.['t/T_S']?.entries?.[0] ?? null; },
      creditsWait() { return rop3.terminalWaits.credits; },
      creditsFinished() { canvas.dataset.rop3CreditsFinished = '1'; },
      /** EventMgr_freeStaff @0x46120: the credits surface frees the VM park
       *  (op30) so the interpreter resumes the staff-roll chunk tail. */
      creditsResolve() { return rop3.session.resolveCredits(); },
      // ORIGINAL-BUG P3-S17-R2-03: QuickSave_KeyPressed @0x530a8 unconditionally writes 4 to em+0x503 on step 1 dismissal, drawing one black gameover cleanup frame even for non-death saves.
      onMsgEvent(type = 4) {
        if ((() => (typeof shouldSkipRop3CleanupFrame === 'function' ? shouldSkipRop3CleanupFrame(type, rop3.session?.wait ?? null, typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null) : false))()) return;
        if (typeof rop3 !== 'undefined' && typeof rop3?.session?.onMsgEvent === 'function') {
          rop3.session.onMsgEvent(type);
        }
      },
      // ---- [p3-G3] select surface seam (the select adapter's ONLY calls) ----
      // selectState(): the live select struct (op 87..90) for the adapter's
      // row/cursor/back-zone walk — the same fields the native row loop
      // reads (EventMgr_checkTouchSelect @0x41dc4 walks rows, compares the
      // cursor halfword @0x41f08, injects -5 on the cursor row @0x41f20).
      // selectShift/selectConfirm ride the VM's OWN verbs (moveSelectCursor
      // / beginSelectConfirm); selectBack is the -16 arm of
      // EventMgr_KeyPressed @0x49804: TimerPause/RTimerPause/STimerPause +
      // GameMenu_OnMsgOpen(0,1) @0x59108 with the select LEFT PARKED (the
      // pump's shell-hold arms reproduce the pause; unpausing is the menu's
      // own close tail @0x5674c family).
      selectState() {
        const s = rop3.session;
        if (s.wait !== 'select' || s.select === null) return null;
        const sel = s.select;
        return {
          options: sel.options.map((o) => ({ labelText: o.labelText })),
          selected: sel.selected,
          closePhase: sel.closePhase,
          // EventMgr_drawSelect @0x491f8-0x49200 / closeEvtPopup @0x419d8: the
          // phase-8 draw frees the popup descriptor and draws nothing; the
          // surface owns no plan from that frame on.
          released: sel.released === true,
          id: sel.id,
          opcode: sel.opcode,
          timerTotalSec: Number.isInteger(sel.timerTotalSec) ? sel.timerTotalSec : -1,
          displaySeconds: Number.isInteger(sel.displaySeconds) ? sel.displaySeconds : -1,
          // [rop3-parity-select] the live STimer words drawSelect @0x49390-0x493f4
          // hands EventMgr_drawSTimer @0x48d64: limit/elapsed (floor seconds),
          // show = [em+0x451] (setSelect @0x4331c-0x4332c; ops 87/88 unshown).
          // loaded = [em+0x460]: STimerOn GM_LoadImage(i/IMG_STIMER) only when
          // show != 0 (@0x42a44-0x42a64) — here the host's async sheet, so the
          // clock stays wholly undrawn (@0x48dd8 gate) until it lands.
          timerLimitMs: sel.timerLimitMs,
          timerElapsedMs: sel.timerElapsedMs,
          timerPaused: sel.timerPaused === true,
          timerPendingStartMs: sel.timerPendingStartMs ?? null,
          // S10-01: the last charged STimer draw sample, so the painter
          // previews the same drawNow - sample interval the VM banks
          // (EventMgr_drawSTimer @0x48ec0-0x48f18).
          timerLastSampleMs: sel.timerLastSampleMs ?? null,
          timerShow: sel.timerShow === 1 ? 1 : 0,
          timerLoaded: sel.timerShow === 1 && rop3StimerImage() !== null,
        };
      },
      selectShift(delta) {
        try { return rop3.session.moveSelectCursor(delta); } catch (error) {
          canvas.dataset.rop3SelectError = String(error?.message ?? error);
          return null;
        }
      },
      selectTimerStart(nowMs) {
        // [S14-04] EventMgr_KeyPressed @0x49850-0x49860: first UP/DOWN unpauses
        // choice timer at key event via EventMgr_STimerPause(0) @0x4288c.
        try { return rop3.session.startSelectTimerAt(nowMs); } catch (error) {
          canvas.dataset.rop3SelectError = String(error?.message ?? error);
          return null;
        }
      },
      selectConfirm(row, occurrenceId, via) {
        try { return rop3.session.beginSelectConfirm(row, occurrenceId, via); } catch (error) {
          canvas.dataset.rop3SelectError = String(error?.message ?? error);
          return null;
        }
      },
      selectBack() {
        if (rop3Shell.menu !== null || rop3Shell.leaf !== null) return 'menu-open';
        // EventMgr_KeyPressed @0x49804-@0x49814: -16 returns while the
        // answered close phase word (+0x1c) is nonzero.
        const closePhase = rop3.session.select?.closePhase;
        if (Number.isInteger(closePhase) && closePhase !== 0) {
          canvas.dataset.rop3MenuKey = 'select:-16:answered';
          return 'answered';
        }
        const out = rop3OpenGameMenu();
        canvas.dataset.rop3MenuKey = `select:-16:${out}`;
        return out;
      },
      // ---- [p3-G3] no-incsavecnt-on-save: GameData_incSaveCnt @0x4f0fc ----
      // The manual saveType(0) arm runs it BEFORE the writes (saves.js
      // saveRun); the scripted saveType(3) arm never does.
      incSaveCnt() { return incSaveCntRoP3(rop3.session.game); },
      // [P3-C33] QuickSave_getNoSave @0x52368 twin: the _isNoSave byte @0xbcc1c that op25
      // raises (@0x4b1b8) and the manual save (SysMenu_select row 1 @0x5677c) reads.
      isNoSave() { return rop3.session.game?.noSave === true; },
      // [P3-C38] the frames on which no manual save can exist (quicksave3's belt asks this before a mode-0 open)
      manualSaveBlockedBy() {
        if (rop3Mini) return 'minigame';
        const w = rop3.session?.wait ?? null;
        return w === 'minigame' || w === 'gameover' || w === 'credits' ? w : null;
      },
      // [rop3-parity-lifecycle] every save opens QuickSave_OnMsgOpen first
      // (@0x53138 PlaytimePause(1): the live run folds into _lPlayTime), then
      // saveKGameData clamps it back into RAM (@0x4e874/@0x4e8d8).
      foldPlaytimeForSave() {
        const opts = arguments[0] ?? true;
        if (opts !== false && opts?.pause !== false) {
          try { playtimePauseRoP3(rop3PlayClock, rop3.session.game, 1); } catch (error) {
            canvas.dataset.rop3SaveError = String(error?.message ?? error);
          }
        }
        foldPlaytimeForSaveRoP3(rop3.session.game);
      },
      stepMainFrame: () => rop3.stepMainFrame?.(),
      mainFrameNo: () => rop3.mainFrameNo?.(),
      // ---- minigame mount seam (minigames/index.js ctx + resolveMinigame) ----
      // The VM parks with wait='minigame' and pendingRequest {slot,backImgIdx}
      // (op23 two-stage request); the host builds the launch ctx the committed
      // contract demands and resolves through the VM's own resolveMinigame
      // (MiniGame_ExitMiniGame: the slot's OWN SUC/FAIL bit + origin re-entry).
      minigameCreateCtx(slot) {
        const g = rop3.session.game;
        const miniNow = Number.isFinite(rop3.session.gameTimeMs) ? rop3.session.gameTimeMs : 0;
        // MiniGame_TimerSet/Pause @0x7919c/@0x79134/@0x79138 each sample
        // MC_knlCurrentTime: translate the wall interval since the mount into
        // the minigame's ctx clock domain.
        const mountWall = typeof rop3WallNow === 'function' ? rop3WallNow() : null;
        const ctx = {
          slot,
          nowMs: miniNow,
          // [S18-06] After the host installs this launch, every timer sample
          // must be the SAME translated wall domain the frame/input path
          // hands to MiniGame_Render: rop3Mini.clockMs spends only the time
          // after LoadFrame_Finalize (the loader interval is not charged),
          // and rop3MiniStep's key sample adds the since-pump tail. Sampling
          // the mount-relative clock here would put TimerPause(0/@0x79134)
          // in a domain that still contains the discarded loader time, so a
          // 1000 ms art load left Press with 10975 instead of 9975 ms.
          // Before the mount exists the fallback is the mount instant; the
          // ctx timer is armed paused there and only resumes later.
          clock: mountWall === null ? undefined : () => {
            if (typeof rop3Mini !== 'undefined' && rop3Mini && rop3Mini.slot === slot) {
              let now = rop3Mini.clockMs + Math.floor(rop3Mini.wallPendingMs || 0);
              if (typeof rop3PumpWallLastMs === 'number' && rop3PumpWallLastMs) {
                now += rop3WallNow() - rop3PumpWallLastMs;
              }
              return now;
            }
            return miniNow + (rop3WallNow() - mountWall);
          },
          // MiniGame_Initialize @0x7e0e8 runs on the SAME global UM_Random
          // state as every script opcode: Light draws UM_Rand(0,1) for slot 2
          // (@0x7e52c) / UM_Rand(2,3) for slot 3 (@0x7e320), Digi draws its
          // commands and Puzzle its row. Supply the VM's stream (UM_Rand
          // @0x8f698) so the host launch consumes the native draws in order.
          // create() validates the range (fail closed on a bad draw).
          rng: (lo, hi) => {
            const loN = Math.ceil(lo);
            const hiN = Math.floor(hi);
            if (!Number.isInteger(loN) || !Number.isInteger(hiN) || hiN < loN) {
              throw new RangeError(`rop3 minigame rng: bad range [${String(lo)},${String(hi)}]`);
            }
            return rop3.session.rng(loN, hiN);
          },
        };
        if (slot === 0 || slot === 1) {
          // Persisted _iAnalogKey @0xa8134 (dg_u analogKey0): the dial answer
          // is store data, never fabricated — when the live run carries no
          // 4-byte key the contract throws BY DESIGN (mount fails closed).
          if (Array.isArray(g.analogKey0) && g.analogKey0.length === 4) ctx.answer = [...g.analogKey0];
        }
        return ctx;
      },
      minigameResolve(pack) { return rop3.session.resolveMinigame(pack); },
      minigameAdvanceClock(deltaMs) {
        try { rop3.session.advanceGameClock(deltaMs); } catch { /* clock not owner-eligible */ }
      },
      // [SB-03/P3-C04] MiniGame_SetPop @0x7b2a4/0x7b2ac and ExitMiniGame
      // @0x7d578/0x7d580 bank through TimerPause(1): accrue the transition
      // interval onto clocks actually RUNNING (a load-paused clock banks
      // zero), never resume, never poll.
      minigameBankClock(deltaMs) {
        try { rop3.session.bankRoP3Timers(deltaMs); } catch { /* clock not owner-eligible */ }
      },
      // [SB-03/P3-C04] QuickSave_OnMsgOpen @0x53128/0x53130 (TimerPause(1) /
      // RTimerPause(1), bank + freeze) and MiniGame_SetPop @0x7b2a4/0x7b2ac:
      // the quicksave machine (saves.js ctx.session) pauses through this
      // seam; the flag must reach the VM verbatim (`flag === true` pauses,
      // anything else resumes — a flagless call would resume).
      pauseRoP3Timers(flag) {
        try {
          const options = arguments.length > 1 ? arguments[1] : undefined;
          // TimerPause(1)/RTimerPause(1)/PlaytimePause(1) read
          // MC_knlCurrentTime INSIDE the pause call (@0x5011c-@0x50138,
          // @0x4fe24-@0x4fe40, @0x4fcc4-@0x4fcec): the interval since the
          // last rAF slice belongs to the clock, not to the frame that never
          // ran. Sample the wall clock at this boundary and bank through it;
          // the next pump starts from the same instant, so nothing is
          // charged twice (S18-06).
          let boundaryMs = 0;
          if (flag === true) {
            // `typeof` guards keep this seam usable by the committed host
            // harness, which executes this method with only the original
            // bindings: no wall/perf sample there means no extra boundary.
            const wallNow = typeof rop3WallNow === 'function' ? rop3WallNow() : Date.now();
            const wallLast = typeof rop3PumpWallLastMs === 'number' ? rop3PumpWallLastMs : 0;
            boundaryMs = wallLast ? wallNow - wallLast : 0;
            if (typeof rop3PumpPerfLastMs === 'number') {
              const monoNow = typeof rop3MonotonicNow === 'function' ? rop3MonotonicNow() : wallNow;
              rop3PumpPerfLastMs = monoNow;
            }
            if (typeof rop3PumpWallLastMs === 'number') rop3PumpWallLastMs = wallNow;
          }
          // Clocks that are RUNNING bank through the boundary (@0x5011c-@0x50138);
          // a paused clock banks nothing (@0x500fc beq @0x50100).
          // MiniGame_SetElementFunc @0x7d3a8 installs GameFrame_HideNotify
          // (GOT +0x768 @0x50180): hide banks room and playtime clocks through
          // the hide boundary for minigame owners too (S18-01).
          // SetPop / Exit freeze call does not bank again or pause playtime.
          let wait = null;
          try { wait = rop3?.session?.wait ?? null; } catch { /* non-session harness */ }
          const bankEligible = flag === true && (typeof rop3GameStarted !== 'boolean' || rop3GameStarted) && (options?.lifecycle === true || wait !== 'minigame');
          if (bankEligible) {
            const bMs = (() => (typeof clampRoP3ClockDelta === 'function' ? clampRoP3ClockDelta(boundaryMs, null) : boundaryMs))();
            const pendBase = typeof rop3RoomWallPendingMs === 'number' && Number.isFinite(rop3RoomWallPendingMs) ? rop3RoomWallPendingMs : null;
            if (pendBase !== null || bMs !== 0) {
              const pendMs = (pendBase ?? 0) + bMs;
              const wholeMs = Math.floor(pendMs);
              rop3RoomWallFracMs = pendMs - wholeMs; // sub-ms remainder carries
              rop3RoomWallPendingMs = undefined;
              if (wholeMs !== 0) rop3.session.bankRoP3Timers(wholeMs);
            }
          }
          if (bankEligible) {
            // QuickSave_OnMsgOpen also banks PlaytimePause(1) @0x53138.
            // GameFrame_HideNotify banks PlaytimePause(1) @0x5018c.
            const playPend = (Number.isFinite(rop3PlayWallPendingMs) ? rop3PlayWallPendingMs : 0) + boundaryMs;
            const playMs = Math.floor(playPend);
            rop3PlayWallPendingMs = playPend - playMs;
            playtimeAdvanceRoP3(rop3PlayClock, playMs, (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))());
            playtimePauseRoP3(rop3PlayClock, rop3.session.game, 1);
          }
          return rop3.session.pauseRoP3Timers(flag === true);
        } catch { return null; }
      },
      // ---- HUD band input seam: the synthetic key is published AND the three
      // ---- owned leaves open (GameFrame_KeyProc @0x50ed8 contract) ----
      /** GameFrame_checkTouchPoint @0x4f870-@0x4f8b8 sends HUD acts through
       *  MainFrame_KeyPressed: while the GameFrame element is idle the key
       *  joins the SAME first-key latch (@0x50574-@0x50590) and only the
       *  frame's KeyProc executes the arm. */
      hudKey(key, point = null) {
        if (!rop3GameStarted) return;
        const k = Number(key);
        const eventActive = rop3.session?._popupRetirePending === true
          || rop3.session?.popupAckedThisFrame?.() === true
          || (rop3.session?.funcQueue?.length ?? 0) > 0;
        if (eventActive) {
          canvas.dataset.rop3MenuKey = `hud:0x${(k >>> 0).toString(16)}:event-blocked`;
          return 'event-blocked';
        }
        if (!rop3Shell.menu && !rop3Shell.leaf && rop3.session.wait === null
          && (rop3.session.funcQueue?.length ?? 0) === 0 && k !== -5 && k !== 0x35) {
          if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
            // HUD band tap: MainFrame_PointPress @0x6e464 calls stuOnEvent
            // @0x6e498 (overwrites stu act code at [stu+0x10] on every press)
            // and MainFrame_setTouchPoint @0x6e0f4 (refuses coordinate when
            // pending X > 0). GameFrame_checkTouchPoint @0x4f808 consumes both
            // latches at Process time (@0x51e94). rop3HudVmKey is published
            // when the frame latches the classified key.
            if (!rop3WorldNav || rop3WorldNav.mapId !== rop3.session.mapId) rop3ResetWorldNav();
            const res = rop3.session.world3Touch(point.x, point.y);
            if (rop3WorldNav) rop3PublishIdleNav(rop3WorldNav);
            canvas.dataset.rop3MenuKey = res?.queued === false
              ? `hud:0x${k.toString(16)}:pending-touch`
              : `hud:0x${k.toString(16)}:queued`;
            return;
          }
          // GameFrame_KeyPressed @0x50554 stores the first key and returns;
          // the arm runs ONLY in the scheduled GameFrame_Process KeyProc pass
          // (@0x51eac / @0x51ed4). Running `_world3KeyProc` here executed the
          // arm on the input event, before the frame (a quick down/up would
          // open a menu the APK never opens).
          const accepted = rop3.session.world3KeyDown(k, performance.now());
          canvas.dataset.rop3HudVmKey = String(key);
          canvas.dataset.rop3MenuKey = accepted === false
            ? `hud:0x${(k >>> 0).toString(16)}:latched`
            : `hud:pending:0x${k.toString(16)}`;
          return;
        }
        return rop3Session.hudKeyArm(k);
      },
      /** The KeyProc arms themselves (run from the frame processor). */
      hudKeyArm(key) {
        const k = Number(key);
        const d = canvas.dataset;
        const eventActive = rop3.session?._popupRetirePending === true
          || rop3.session?.popupAckedThisFrame?.() === true
          || (rop3.session?.funcQueue?.length ?? 0) > 0;
        if (eventActive) {
          d.rop3MenuKey = `hud:0x${(k >>> 0).toString(16)}:event-blocked`;
          return 'event-blocked';
        }
        // GameFrame_KeyPressed @0x50554 latches ONE pending key (an occupied
        // latch rejects a new key) and GameFrame_KeyProc @0x50ed8 keeps it
        // across camera/banner/cursor-motion frames (@0x50f00-@0x50f2c pop
        // without the -9999 consume store). The latch is the VM's OWN
        // _iKeyCode (`session.world3KeyDown/Up`), so a HUD shortcut and a
        // world direction/OK key can never occupy two slots: KeyPressed
        // rejects the second press and KeyProc's gate owns both. KeyProc
        // calls back through `session.world3HudKey` once the gate opens.
        const roomOwnsFrame = !rop3Shell.menu && !rop3Shell.leaf && rop3.session.wait === null;
        if (roomOwnsFrame) {
          const held = rop3.session._world3Key;
          if (held !== null && held !== undefined && held !== k) return 'key-held';
          if (!rop3RoomKeyGateOpen()) {
            if (!rop3.session.world3KeyDown(k, performance.now())) return 'key-held';
            d.rop3MenuKey = `hud:pending:0x${k.toString(16)}`;
            return 'queued';
          }
        }
        d.rop3HudVmKey = String(k);
        // A HUD notebook leaf (MissionMenu / MiniMap) owns the element: its
        // KeyPressed answers the digit keys (0x37 / 0x39 close once the
        // paper settles, 0x33 is no key of theirs).
        if (rop3Shell.leaf?.nb && !rop3Shell.menu && (k === 0x33 || k === 0x37 || k === 0x39)) {
          rop3NotebookKeyNative(k, `hud:0x${k.toString(16)}`);
          return;
        }
        if (k === 0x37) { // '7' MissionMenu_OnMsgOpen(1) @0x510f4
          if (rop3Shell.leaf?.kind === 'mission') rop3NotebookKeyNative(0x37, 'hud:0x37');
          else {
            if (rop3Shell.menu) rop3CloseGameMenu('hud:0x37');
            rop3OpenLeaf('mission', {});
            d.rop3MenuKey = 'hud:0x37:mission';
            return 'mission';
          }
          return;
        }
        if (k === 0x39) { // '9' MiniMap_OnMsgOpen(1) @0x51148
          if (rop3Shell.leaf?.kind === 'minimap') rop3NotebookKeyNative(0x39, 'hud:0x39');
          else {
            if (rop3Shell.menu) rop3CloseGameMenu('hud:0x39');
            rop3OpenLeaf('minimap', {});
            d.rop3MenuKey = 'hud:0x39:minimap';
            return 'minimap';
          }
          return;
        }
        if (k === 0x31) { // [P3-C11/CUR-02] HUD '1' act 15000 @0x4f854->@0x4f870: KeyPressed(0x31) -> KeyProc '1' @0x5112c
          // Room-idle only (GameFrame element): a leaf/menu owns its own touch table.
          if (!rop3Shell.leaf && !rop3Shell.menu && rop3.session.wait === null && rop3RoomKeyGateOpen()) {
            const reset = rop3IdleCursorReset();
            d.rop3MenuKey = `hud:0x31:${reset}`;
            return reset;
          }
          d.rop3MenuKey = 'hud:0x31:gated';
          return 'gated';
        }
        if (k === 0x33) { // '3' QuickMenu_OnMsgOpen(1,1) (T_D_IG page 0 act 15001): the item leaf
          // With the bag open the '3' key is QuickMenu_InvenKey's own close arm
          // (@0x89924: Cursor_changeHandCursor + GameFrame_SetElementFunc).
          if (rop3Shell.leaf?.kind === 'item') {
            if (rop3Shell.leaf.qm) rop3QmKeyNative(0x33, 'hud:0x33');
            else rop3CloseLeaf('hud:0x33:toggle');
          }
          else {
            if (rop3Shell.menu) rop3CloseGameMenu('hud:0x33');
            // ORIGINAL-BUG P3-S05-R2-V02: GameFrame_KeyProc @0x51108/@0x51110 pauses timers on key 0x33 BEFORE QuickMenu_OnMsgOpen @0x5111c
            rop3.session?.pauseRoP3Timers?.(true);
            // QuickMenu_OnMsgOpen @0x89de0..0x89df4 gates a hidden/type-2 live
            // cursor BEFORE any mutation; a gated open must not be reported as
            // an item leaf (use rop3OpenLeaf's own return value).
            const out = rop3OpenLeaf('item', {});
            (() => (typeof recoverGatedItemPause === 'function' ? recoverGatedItemPause(out, rop3.session, typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null) : undefined))();
            d.rop3MenuKey = out === 'gated' ? 'hud:0x33:gated' : 'hud:0x33:item';
            if (out === 'leaf:item') return 'item';
          }
          return;
        }
        if (k === -16) { // right softkey GameMenu_OnMsgOpen(0,1) @0x511bc
          if (rop3Shell.menu) rop3FadeCloseGameMenu('hud:-16:toggle');
          else {
            // Idle-only gate (GameFrame_KeyProc entry gates @0x50ef0-0x50f2c +
            // [ev+#0x1c]==0 @0x4980c + [0x5c9]==0 @0x49680; minigame owns its
            // own frame @0x7d0f0): refuse over dialogue/select/popup/minigame
            // or any other non-idle state. Fail CLOSED on unreadable state.
            let menuSnap = null;
            try { menuSnap = rop3.session.snapshot(); } catch { menuSnap = null; }
            let menuPopupOpen = false;
            try { menuPopupOpen = !!rop3Host?.menu?.status?.()?.popup; } catch { menuPopupOpen = true; }
            const menuAllowed = rop3MenuEntryAllows(menuSnap, {
              miniMounted: rop3Mini !== null && rop3Mini !== undefined,
              popupOpen: menuPopupOpen,
              collectionOpen: rop3Shell.collection !== null && rop3Shell.collection !== undefined,
            });
            if (!menuAllowed) {
              d.rop3MenuKey = `hud:-16:refused:${menuSnap?.wait ?? 'unknown'}`;
              return;
            }
            if (rop3Shell.leaf) rop3CloseLeaf('hud:-16');
            rop3OpenGameMenu();
            d.rop3MenuKey = 'hud:-16:gamemenu';
            return 'gamemenu';
          }
          return;
        }
        if (k === 0x2a) { // [P3-C23] '*' act 15006 -> GameFrame_KeyProc 0x2a @0x5106c (TimerPause/RTimerPause + _isSituOn-gated chunk 4)
          d.rop3MenuKey = `hud:0x2a:${rop3SituationKey()}`;
          return;
        }
      },
      // ---- in-game GameMenu seam (the menu adapter's ONLY session calls) ----
      menuTap(lx, ly) {
        if (rop3Shell.menu) return rop3DeferShellTap(lx, ly);
        if (rop3Shell.leaf?.kind === 'item' && rop3Shell.leaf.qm) return rop3DeferQmTap(lx, ly);
        if (rop3Shell.leaf?.nb) return rop3DeferNbTap(lx, ly);
        if (rop3Shell.leaf) return rop3LeafTap(lx, ly);
        return 'none';
      },
      menuKey(key) {
        const d = canvas.dataset;
        if (rop3Shell.leaf) {
          // CharMenu_KeyPressed @0x33ed0, KeywordMenu_KeyProc @0x6d03c,
          // TimeLine_KeyProc @0x5a0dc and SysMenu_KeyPressed @0x5975c: '1' / '3'
          // (in game, paper settled) -> GameMenu_LeftRight @0x56318 (the tab
          // strip's keyLeftRight over five tabs, then GameMenu_select).
          // S12-06: A latched notebook direction rejects 1/3 tab shortcuts until release
          if (typeof rop3NbHold !== 'undefined' && rop3NbHold && ['keyword', 'timeline'].includes(rop3Shell.leaf?.kind)) {
            d.rop3MenuKey = `leaf:${rop3Shell.leaf.kind}:${rop3Shell.leaf.nb?.view}:${key}:latched`;
            return 'latched';
          }
          if ((key === '1' || key === '3') && rop3Shell.menu && !rop3Shell.leaf.subLeaf && !rop3Shell.leaf.detail
            && (!rop3Shell.leaf.nb || rop3Shell.leaf.nb.view === rop3Shell.leaf.kind)
            && ['char', 'sys'].includes(rop3Shell.leaf.kind)) {
            if (isMovingPaperMot(rop3Shell.menu.paper.paperMot)) { d.rop3MenuKey = `leaf:${rop3Shell.leaf.kind}:paper-moving`; return 'paper-moving'; }
            return rop3LeafLeftRight(key === '1');
          }
          if (rop3Shell.leaf.kind === 'item' && rop3Shell.leaf.qm) {
            const native = ROP3_QM_NATIVE_KEY[key];
            if (native === undefined) { d.rop3MenuKey = `leaf:item:key:${key}:none`; return 'none'; }
            return rop3QmKeyNative(native, `key:${key}`);
          }
          if (rop3Shell.leaf.kind === 'opt' && rop3Shell.leaf.st) {
            const native = ROP3_OPT_NATIVE_KEY[key];
            if (native === undefined) { d.rop3MenuKey = `leaf:opt:key:${key}:none`; return 'none'; }
            return rop3OptKeyNative(native, `key:${key}`);
          }
          if (rop3Shell.leaf.nb && rop3Shell.menu && ['char', 'keyword', 'timeline'].includes(rop3Shell.leaf.kind)) {
            const native = ROP3_NB_NATIVE_KEY[key];
            if (native === undefined) { d.rop3MenuKey = `leaf:${rop3Shell.leaf.kind}:key:${key}:none`; return 'none'; }
            return rop3NbKey(native, `key:${key}`);
          }
          if ((rop3Shell.leaf.kind === 'mission' || rop3Shell.leaf.kind === 'minimap') && rop3Shell.leaf.nb) {
            const native = ROP3_NB_NATIVE_KEY[key];
            if (native === undefined) { d.rop3MenuKey = `leaf:${rop3Shell.leaf.kind}:key:${key}:none`; return 'none'; }
            return rop3NotebookKeyNative(native, `key:${key}`);
          }
          if (key === 'CLR') {
            // Detail dismiss lands back on the list; list cancel closes the
            // leaf (in-game -> DetailMenu_Close; out-of-game collection view
            // handles its own CollMain return).
            if (rop3Shell.leaf.detail) {
              rop3Shell.leaf.detail = null;
              d.rop3MenuKey = 'leaf:keyword:detail-close';
              return 'detail-close';
            }
            if (rop3Shell.leaf.kind === 'sys' && (rop3Shell.leaf.subLeaf === 'help' || rop3Shell.leaf.subLeaf === 'quit')) {
              if (rop3Shell.menu?.paper && isMovingPaperMot(rop3Shell.menu.paper.paperMot)) return 'paper-moving';
              return rop3CloseSysHelp(`leaf:sys:${rop3Shell.leaf.subLeaf}:key:-16`);
            }
            if (rop3Shell.leaf.kind === 'sys' && !rop3Shell.leaf.subLeaf) {
              // SysMenu_KeyPressed 0x59608 calls GameMenu_isMovingPaperMot
              // 0x520b4 first and returns at 0x59750 while the sheet moves.
              if (rop3Shell.menu?.paper && isMovingPaperMot(rop3Shell.menu.paper.paperMot)) {
                d.rop3MenuKey = 'leaf:sys:paper-moving';
                return 'paper-moving';
              }
              return rop3CloseSysSheet('leaf:sys:key:-16');
            }
            return rop3CloseLeaf('key:CLR');
          }
          if (rop3Shell.leaf.kind === 'keyword' && (key === 'left' || key === 'right' || key === 'up' || key === 'down')) {
            // pressUDLRKey: keyUpDownRowNoLoop @0x777fc CLAMPS (no wrap) +
            // keyLeftRight; first-row UP guard consumes at curSel <= 6.
            const leaf = rop3Shell.leaf;
            if (leaf.detail) {
              // [rop3-host-r4]
              if (key === 'left' || key === 'right') {
                const delta = key === 'left' ? -1 : 1;
                const ids = Array.isArray(leaf.ids) ? leaf.ids : [];
                const next = Math.max(0, Math.min(ids.length - 1, (leaf.detail.idx ?? 0) + delta));
                leaf.cursor = next;
                const detailId = rop3OpenKeywordDetail(leaf, next);
                return `detail:${detailId}`;
              }
              return 'detail';
            }
            const ids = Array.isArray(leaf.ids) ? leaf.ids : [];
            if (ids.length === 0) { d.rop3MenuKey = 'leaf:keyword:empty'; return 'none'; }
            const delta = key === 'left' ? -1 : key === 'right' ? 1 : key === 'up' ? -7 : 7;
            const next = Math.max(0, Math.min(ids.length - 1, leaf.cursor + delta));
            leaf.cursor = next;
            const id = ids[next];
            const sw = rop3SafeSwitch(() => getSwitchKeywordRop3(rop3.session.game, id));
            const subject = sw !== null && sw >= 2 ? rop3ShellCatalog(getKeywordSubect, id) : null;
            if (subject !== null) d.rop3LeafTitle = subject;
            d.rop3LeafExtra = `cursor:${next}:id:${id}:bit:${sw}:total:${ids.length}`;
            d.rop3MenuKey = `leaf:keyword:cursor:${next}`;
            return `cursor:${next}`;
          }
          if (rop3Shell.leaf.kind === 'keyword' && key === 'OK' && !rop3Shell.leaf.detail) {
            // KeyProc -5/0x35 arm (total>0): KeywordDscMenu_OnMsgOpen(curSel).
            const leaf = rop3Shell.leaf;
            const ids = Array.isArray(leaf.ids) ? leaf.ids : [];
            if ((leaf.cursor ?? 0) < ids.length) return `detail:${rop3OpenKeywordDetail(leaf, leaf.cursor ?? 0)}`;
            return 'none';
          }
          if (rop3Shell.leaf.kind === 'mission' && (key === 'left' || key === 'right' || key === 'up' || key === 'down')) {
            const leaf = rop3Shell.leaf;
            const g = rop3.session.game;
            const delta = key === 'left' ? -1 : key === 'right' ? 1 : key === 'up' ? -5 : 5;
            const next = Math.max(0, Math.min(ROP3_MISSION.total - 1, leaf.cursor + delta));
            leaf.cursor = next;
            d.rop3LeafTitle = rop3ShellCatalog(getMissionTitle, next) ?? d.rop3LeafTitle;
            d.rop3LeafExtra = `cursor:${next}:bit:${rop3SafeSwitch(() => getSwitchMissionRop3(g, next))}`;
            d.rop3MenuKey = `leaf:mission:cursor:${next}`;
            return `cursor:${next}`;
          }
          if (rop3Shell.leaf.kind === 'sys' && rop3Shell.leaf.subLeaf === 'quit' && rop3Shell.leaf.yesno) {
            // QuitGame_KeyPressed @0x59284: ignored while the paper moves; LEFT/RIGHT
            // toggle _isYesNoLSel + changeCMCursorEff(0, 2) (@0x593d8/@0x593f0);
            // OK on 예 -> LoadFrame_setLoadWhat(5) (@0x59438), on 아니오 -> back.
            const leaf = rop3Shell.leaf;
            if (rop3Shell.menu?.paper && isMovingPaperMot(rop3Shell.menu.paper.paperMot)) return 'paper-moving';
            if (key === 'left' || key === 'right') {
              leaf.yesno = { ...leaf.yesno, isYesNoLSel: leaf.yesno.isYesNoLSel ? 0 : 1 };
              leaf.cm = { action: 2, cell: 0 };
              d.rop3MenuKey = `leaf:sys:quit:move:${leaf.yesno.isYesNoLSel ? 0 : 1}`;
              return 'quit:move';
            }
            if (key === 'OK') {
              if (leaf.yesno.isYesNoLSel) {
                rop3StageQuitToMainMenu();
                return 'closed';
              }
              rop3CloseSysHelp('leaf:sys:quit:no');
              return 'quit:no';
            }
            return 'quit:none';
          }
          if (rop3Shell.leaf.kind === 'sys' && rop3Shell.leaf.subLeaf === 'help') {
            const code = ROP3_OPT_NATIVE_KEY[key]; // up -1, down -2, left -3, right -4, OK -5, CLR -16
            return rop3SysHelpKeyNative(Number.isInteger(code) ? code : 0, `key:${key}`);
          }
          if (rop3Shell.leaf.kind === 'sys' && !rop3Shell.leaf.subLeaf && (key === 'up' || key === 'down' || key === 'OK')) {
            // SysMenu_KeyPressed @0x59600: ignored while the paper moves
            // (@0x59608); UP/DOWN -> MenuFrame_keyUpDown (shiftRow, wraps over the
            // four rows) + changeCMCursorEff(0, 0) (@0x59798); OK -> SysMenu_select.
            const leaf = rop3Shell.leaf;
            if (rop3Shell.menu?.paper && isMovingPaperMot(rop3Shell.menu.paper.paperMot)) { d.rop3MenuKey = 'leaf:sys:paper-moving'; return 'paper-moving'; }
            if (key === 'OK') return rop3SysActivate(leaf.cursor ?? 0);
            const next = ((leaf.cursor ?? 0) + (key === 'up' ? 3 : 1)) % 4;
            leaf.cursor = next;
            leaf.cm = { action: 0, cell: 0 };
            d.rop3MenuKey = `leaf:sys:cursor:${next}`;
            return `cursor:${next}`;
          }
          if (rop3Shell.leaf.kind === 'item') {
            // I1 item path (src/game/rop3/items3.js). The KEY->intent table is
            // the shell-convenience mapping (the native item-leaf confirm entry
            // past the 8-state machine @0x89b6c is UNLOCATED); every word the
            // intents execute is the pinned native chain. Tables (mix/recipe/
            // disasm rows) resolve HERE from the served content and go down to
            // the drivers — an absent table refuses per publish, never guesses.
            const leaf = rop3Shell.leaf;
            const g = rop3.session.game;
            const bag = Array.isArray(g.itemSlots) ? g.itemSlots : [];
            const want = rop3ItemLeafKey(key, {
              cursor: leaf.cursor ?? 0, bagLength: bag.length, armedSlot: leaf.armedSlot ?? null,
            });
            leaf.cursor = want.nextCursor;
            if (want.intent === 'move') {
              const nm = rop3ItemData?.itemById.get(bag[want.slot])?.name ?? null;
              if (nm !== null) d.rop3LeafTitle = nm;
              d.rop3LeafExtra = `cursor:${want.slot}:bag:${bag.length}:armed:${leaf.armedSlot ?? 'none'}`;
              d.rop3MenuKey = `leaf:item:cursor:${want.slot}`;
              return `cursor:${want.slot}`;
            }
            if (want.intent === 'use') {
              try {
                rop3.session.confirmItemUseSlot(want.slot);
                leaf.armedSlot = want.slot;
                d.rop3LeafExtra = `use:${want.slot}:type:${bag[want.slot]}:armed:cursor1`;
                d.rop3MenuKey = `leaf:item:use:${want.slot}`;
                return 'use';
              } catch (error) {
                d.rop3MenuKey = `leaf:item:refuse:use:${String(error?.message ?? error).slice(0, 160)}`;
                return 'refuse';
              }
            }
            if (want.intent === 'merge') {
              const heldType = bag[want.held];
              const mix = rop3ItemData?.itemById.get(heldType)?.mix;
              if (!Array.isArray(mix)) {
                d.rop3MenuKey = 'leaf:item:refuse:merge-nodata';
                d.rop3LeafExtra = `merge:${want.held}+${want.slot}:no-mix-table`;
                return 'refuse';
              }
              const rows = mix.map((recipeId) => {
                const recipe = Number.isInteger(recipeId) && recipeId >= 0
                  ? rop3ItemData.recipeById.get(recipeId) : null;
                return recipe ? { in0: recipe.in0, in1: recipe.in1, results: [recipe.result0, recipe.result1] } : null;
              });
              try {
                const out = rop3.session.confirmItemMerge(want.held, want.slot, rows);
                if (out.merged) {
                  leaf.armedSlot = null;
                  d.rop3LeafExtra = `merged:${out.held}+${out.partner}->${out.result}:m0`;
                  d.rop3MenuKey = `leaf:item:merge:${want.held}+${want.slot}`;
                  return 'merge';
                }
                // None of the held item's ordered other-input slots matched;
                // the armed item stays held, nothing consumed.
                d.rop3LeafExtra = `pair-mismatch:${out.held}+${out.partner}`;
                d.rop3MenuKey = 'leaf:item:merge-miss';
                return 'merge-miss';
              } catch (error) {
                d.rop3MenuKey = `leaf:item:refuse:merge:${String(error?.message ?? error).slice(0, 160)}`;
                return 'refuse';
              }
            }
            if (want.intent === 'disasm') {
              const type = bag[want.slot];
              const dis = rop3ItemData?.itemById.get(type)?.disAsm;
              const row = Number.isInteger(dis) && dis >= 0 ? rop3ItemData.disasmById.get(dis) : null;
              if (!row) {
                d.rop3MenuKey = 'leaf:item:refuse:disasm-norow';
                d.rop3LeafExtra = `disasm:${want.slot}:no-row`;
                return 'refuse';
              }
              try {
                const out = rop3.session.confirmItemDisassemble(want.slot, { id: row.id, parentItem: type, outputs: [...row.outputs] });
                if (out.disassembled) {
                  if (leaf.armedSlot === want.slot) leaf.armedSlot = null;
                  else if (Number.isInteger(leaf.armedSlot) && want.slot < leaf.armedSlot) leaf.armedSlot -= 1;
                  d.rop3LeafExtra = `disassembled:${type}->${out.outputs.join('+')}:m1`;
                  d.rop3MenuKey = `leaf:item:disasm:${want.slot}`;
                  return 'disasm';
                }
                d.rop3LeafExtra = `disasm-notice:${out.notice}`; // negative-item sink @0x69e6c (r0=5)
                d.rop3MenuKey = 'leaf:item:disasm-sink';
                return 'disasm-sink';
              } catch (error) {
                d.rop3MenuKey = `leaf:item:refuse:disasm:${String(error?.message ?? error).slice(0, 160)}`;
                return 'refuse';
              }
            }
            if (want.intent === 'transfer') {
              // PassKey @0x89364 passes the ARMED item to the next character —
              // the keypad table (@0x893dc, PROVISIONAL context) does not pin
              // which key/which "next": +1 over the 5-char bank is the SHELL
              // mapping, labelled as such; a disarmed use takes the pinned
              // fail sink (notice 0, @0x89390) with no m2.
              const nextChar = ((g.useDataChar ?? 0) + 1) % 5;
              try {
                const out = rop3.session.confirmItemTransfer(nextChar);
                if (out.transferred) {
                  d.rop3LeafExtra = `passed:${g.useData[0]}->char${nextChar}:m2`;
                  d.rop3MenuKey = `leaf:item:transfer:${nextChar}`;
                  return 'transfer';
                }
                d.rop3LeafExtra = `transfer-notice:${out.notice}`; // disarmed sink @0x89390 (r0=0)
                d.rop3MenuKey = 'leaf:item:transfer-sink';
                return 'transfer-sink';
              } catch (error) {
                d.rop3MenuKey = `leaf:item:refuse:transfer:${String(error?.message ?? error).slice(0, 160)}`;
                return 'refuse';
              }
            }
            d.rop3MenuKey = `leaf:item:key:${key}`;
            return `key:${key}`;
          }
          d.rop3MenuKey = `key:${key}`;
          return `key:${key}`;
        }
        if (rop3Shell.menu) {
          const menu = rop3Shell.menu;
          // [p3-G3] gamemenu-digit-aliases-and-cancel-guard — GameMenu_KeyPressed
          // @0x563a8 gates the digit aliases on _isTouchPhone @0xb3357:
          // @0x563b0 loads GOT slot 0xc8c (@0xa758c, R_ARM_RELATIVE addend
          // 0xb3357), @0x563bc `ldrb r3,[r3]` and @0x563c0 `cmp r3,#0; bne
          // 0x563dc` SKIP the '1'->LEFT (@0x563c8 `cmp r0,#0x31; mvneq r0,#2`)
          // and '3'->RIGHT (@0x563d4 `cmp r0,#0x33; beq @0x56544 mvn r0,#3`)
          // remaps. The byte is 1 on this build: MainFrame_IsTouchPhone
          // @0x6da7c is `mov r0,#1; bx lr` and MainFrame_Initialize stores it
          // at 0x6e6ec (`.bss` 0xb3357 is zero until then); onStartApp
          // @0x84eec calls MainFrame_Initialize unconditionally. With the gate
          // set, the jump table @0x563ec (index key+0x10) sends 0x31 (idx 0x41
          // @0x564f0) and 0x33 (idx 0x43 @0x564f8) to `b @0x5651c` = return:
          // the digits are INERT on the strip. LEFT(-3)/RIGHT(-4) and the
          // keypad 0x34/0x36 still run the tab arm @0x56548; it guards the
          // close-transition first: @0x56550 `ldrsb r3,[G]; @0x56554 cmp #2;
          // @0x56558 beq @0x5651c return` — a tab key is refused while the
          // paper flips (state 2). CANCEL @0x56508 keeps the SAME guard
          // (@0x56514 `cmp r3,#2`; equal -> @0x5651c pop REFUSED; else @0x565a8
          // changeGmUiState(2) + [G]:=0 = the close).
          if (key === 'CLR') {
            if (menu.ui.gmUiState === 2) {
              d.rop3MenuKey = 'refuse:state2';
              return 'refuse:state2';
            }
            return rop3FadeCloseGameMenu('key:CLR');
          }
          // [S12-11] GameMenu_KeyPressed @0x563b8-@0x563c4: _isTouchPhone != 0 skips
          // 1/3 tab shortcuts on the main strip; only left/right navigate tabs.
          if (key === 'left' || key === 'right') {
            return rop3GameMenuLeftRight(key === 'right');
          }
          if (key === '1' || key === '3') {
            // _isTouchPhone == 1: no remap, table @0x564f0/@0x564f8 -> @0x5651c return.
            d.rop3MenuKey = `key:${key}:dropped`;
            return `key:${key}:dropped`;
          }
          if (key === 'OK') return rop3OpenTabLeaf(menu.tab);
          d.rop3MenuKey = `key:${key}`;
          return `key:${key}`;
        }
        return 'none';
      },
      // [rop3-host-r4]
      // ---- collection hub seam (the collection adapter's ONLY session call) ----
      collectionActivate(act, extra = {}) {
        // The hub's taps / keys run the native CollMain machine in the host
        // (rop3CollKey / handleRoP3CollectionTap); the adapter seam forwards
        // its key into the same element.
        if (!rop3Shell.collection) return 'none';
        return Number.isInteger(extra.key) ? rop3CollKey(extra.key, `seam:${act}`) : 'none';
      },
      // ---- world seam (cursor3.js is a sibling job; see handleRoP3WorldTap) ----
    };

    const hostCtx = {
      ctx: renderer.ctx,
      canvas,
      publish: (key, value) => { try { canvas.dataset[key] = String(value); } catch { /* detached node */ } },
      mapper: {
        toLogical(clientX, clientY) {
          if (typeof eventLogicalPoint === 'function') {
            return eventLogicalPoint({ clientX, clientY }, LOGICAL_WIDTH, LOGICAL_HEIGHT, { surface: canvas, packId: 3 });
          }
          const rect = canvas.getBoundingClientRect?.();
          if (!rect || !rect.width || !rect.height) return null;
          if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
          return clampTouchToFrame(
            ((clientX - rect.left) * 240) / rect.width,
            ((clientY - rect.top) * 400) / rect.height,
          );
        },
      },
      gameTickMs: 50,
      now: () => rop3WallNow(),
      content: () => rop3Content,
      assets: () => rop3HostArt,
      touch: () => rop3TouchLayouts,
      hudTouch: () => rop3TouchLayouts?.['td/T_D_IG'] ?? null,
      siteBase: siteBaseFromUrl(typeof location !== 'undefined' ? location.href : '/'),
      createPlayer: (src) => new Audio(src),
      session: rop3Session,
      // Native title owner: Title_Render @0x3ff88 (paint + one frame step per
      // tick) and Title_KeyPressed @0x3ff44 (motion-byte dispatch).
      titleNative: {
        paint: async () => {
          // Title_Render @0x3ff88: SM_PlayBg(1) @0x402b4 runs BEFORE drawing graphics
          if (typeof rop3.titlePreDrawAudio === 'function') {
            rop3.titlePreDrawAudio();
            for (const intent of rop3.drainTitleAudio()) {
              if (intent.play === 'bgm') {
                try { rop3Host.audio.handle({ type: 'title', phase: 'enter' }); } catch (error) { canvas.dataset.rop3AudioDrainError = String(error?.message ?? error); }
              } else if (intent.stop === 'bgm') {
                try { rop3Host.audio.handle({ type: 'title', phase: 'exit' }); } catch (error) { canvas.dataset.rop3AudioDrainError = String(error?.message ?? error); }
              }
            }
          }
          const r = await rop3.paintTitle();
          for (const intent of rop3.drainTitleAudio()) {
            if (intent.play === 'bgm') {
              try { rop3Host.audio.handle({ type: 'title', phase: 'enter' }); } catch (error) { canvas.dataset.rop3AudioDrainError = String(error?.message ?? error); }
            } else if (intent.stop === 'bgm') {
              try { rop3Host.audio.handle({ type: 'title', phase: 'exit' }); } catch (error) { canvas.dataset.rop3AudioDrainError = String(error?.message ?? error); }
            }
          }
          return r;
        },
        key: (code) => {
          const r = rop3.titleKey(code);
          for (const intent of rop3.drainTitleAudio()) {
            if (intent.stop === 'bgm') {
              try { rop3Host.audio.handle({ type: 'title', phase: 'exit' }); } catch (error) { canvas.dataset.rop3AudioDrainError = String(error?.message ?? error); }
            }
          }
          return r;
        },
        paintMenu: (curSel) => {
          // MainMenu_OnMsgOpen @0x712e0: MainMenu_loadRes @0x712f8 finishes
          // BEFORE SM_loadBgSoundClip(0) @0x71304 and LoadFrame_Finalize's
          // SM_PlayBg(1) @0x6d864. The deferred fresh open is consumed at that
          // loader-completion seam, never while menu art is still loading.
          // MainFrame_HideNotify @0x6e5f4 stops the timer @0x6e624 and tails
          // SM_StopSound @0x8a434: a hide landing mid-load keeps the deferred
          // open pending for the next visible menu frame instead of playing
          // while hidden; an obsolete boot or owner discards it.
          const openMainMenuAudio = () => {
            if (typeof rop3PendingMainMenuAudio === 'undefined' || !rop3PendingMainMenuAudio) return;
            if (typeof gate !== 'undefined' && typeof token !== 'undefined' && !gate.isCurrent(token)) { rop3PendingMainMenuAudio = false; return; }
            if (typeof rop3AppHidden !== 'undefined' && rop3AppHidden) return;
            if (typeof rop3TitleObserved !== 'undefined' && rop3TitleObserved !== 'menu') { rop3PendingMainMenuAudio = false; return; }
            rop3PendingMainMenuAudio = false;
            try { rop3Host.audio.handle({ type: 'menu', menu: 'main', phase: 'open' }); } catch (error) { canvas.dataset.rop3AudioDrainError = String(error?.message ?? error); }
          };
          return rop3.paintMainMenu(curSel, { onArtReady: openMainMenuAudio });
        }, // MainMenu_Render @0x70c4c
        resetMenu: (full) => rop3.resetMainMenu(full),
        menuMoved: (curSel) => rop3.mainMenuMoved(curSel),
        paintStart: (curSel, mainSel, labels) => rop3.paintStartMenu(curSel, mainSel, labels), // StartMenu_Render @0x8ebb8
        openStart: (fresh = true) => rop3.openStartMenu(fresh, { skipAnim: () => rop3OptionCells()[8] === 1 }),
        startMoved: () => rop3.startMenuMoved(),
        startReady: () => rop3.startMenuReady(),
        // StartMenu_RenderCommon @0x8e9e0 / RestartQ_Render @0x8e590 /
        // RestartSaved_Render @0x8e42c / InitComp_Render @0x8e384: the native
        // confirmation frames over the same backdrop/paper/title art.
        openConfirm: (kind) => rop3.openStartConfirm(kind),
        paintConfirm: (options) => rop3.paintStartConfirm(options),
        paintQuit: (yesNoSel, yes, no, prompt) => rop3.paintQuitMenu(yesNoSel, yes, no, prompt), // QuitMenu_Render @0x6f8fc
        openQuit: (fresh = true) => rop3.openQuitMenu(fresh, { skipAnim: () => rop3OptionCells()[8] === 1 }),
        quitMoved: () => rop3.quitMenuMoved(),
        quitReady: () => rop3.quitMenuReady(),
      },
      // ---- [p3-G3] the select surface's LIVE inputs (never baked) ----
      // deviceSize/deviceCenter are the _lcdG halfwords (the canvas backing
      // store IS this port's live display word — boot.paintDialogue and the
      // band painter read it the same way); selectM is Map_getShowY @0x72378
      // (the live view the renderer paints with); selectFrameNo is the
      // pump's 50 ms-slice blink twin feeding the clock's 0x11 gate
      // (@0x420d0 frameNo%10<=4); paintAssets carries the i/MGR_GUI gbm
      // children (record 82, manifest order — children 17/18 are the clock
      // digit cells 0x11/0x12 per .analysis/rop3/select-paint-build.md).
      // Live select painting runs through `selectbar.js` using `deviceSize`,
      // `deviceCenter`, `selectM`, `selectFrameNo`, and `paintAssets`, while
      // input routes through `selectState`/`selectShift`/`selectConfirm`.
      deviceSize: () => ({ W: canvas.width, H: canvas.height }),
      deviceCenter: () => ({ CX: canvas.width >> 1, CY: canvas.height >> 1 }),
      selectM: () => (rop3WorldNav && rop3WorldNav.mapId === rop3.session.mapId ? rop3WorldNav.view.showY : null),
      selectFrameNo: () => rop3SelectFrameNo,
      paintAssets: () => ({
        font: rop3HostArt?.font ?? null,
        clockBank: rop3HostArt?.banks?.['i/MGR_GUI'] ?? null,
        // [rop3-parity-select] the check sprite (MenuFrame_drawCMEff) and the
        // STimer digit sheet (i/IMG_STIMER, GM_LoadImage @0x42a64)
        cmEff: (c, op) => rop3.drawSelectCMEff?.(c, op),
        stimerImage: rop3StimerImage(),
      }),
      selectCmEff: (action) => rop3.selectCmEff?.(action),
      // [p3-G3] quicksave-done-width-baked: the done-popup width is the live
      // lcdW halfword (@0x53264 `ldrsh r2,[r3,#0x4c]`), read through the
      // canvas display word by the saves adapter's QuickSave machine.
      lcdWidth: () => canvas.width,
      getCurrentSysRow: () => (typeof rop3Shell !== 'undefined' && rop3Shell?.leaf?.kind === 'sys' ? (rop3Shell.leaf.cursor ?? 0) : 1),
      onSysDispatchKey: ({ key, point, step }) => {
        if (typeof rop3Shell === 'undefined' || !rop3Shell?.leaf || rop3Shell.leaf.kind !== 'sys') return undefined;
        const leaf = rop3Shell.leaf;
        // Step 1: SysMenu_checkTouchPoint @0x55dd0: any point in (0, 0, 240, 400)
        // injects -5 (OK) via MainFrame_KeyPressed, calling SysMenu_select(leaf.cursor).
        if (step === 1 || key === 'OK') {
          const cur = leaf.cursor ?? 0;
          if (cur === 1) {
            rop3Host.saves.handleKey('OK');
            return 'sys:save:close';
          }
          return rop3SysActivate(cur);
        }
        // Step 0: SysMenu_checkTouchPoint @0x55d30..0x55dc8:
        if (step === 0 && point) {
          const act = point.act;
          if (act >= 15005 && act <= 15008) {
            const r = act - 15005;
            if (r !== (leaf.cursor ?? 0)) {
              leaf.cursor = r;
              leaf.cm = { action: 0, cell: 0 };
              canvas.dataset.rop3MenuKey = `leaf:sys:cursor:${r}`;
              return `cursor:${r}`;
            }
            return rop3SysActivate(r);
          }
          if (act === 15004) {
            return rop3GameStarted
              ? rop3CloseSysSheet('leaf:sys:tap:-16')
              : rop3DetailMenuClose('leaf:sys:close');
          }
          if (act >= 15000 && act <= 15003) {
            if (rop3Shell.menu) {
              const self = 4;
              const idx = act - 15000;
              const tab = idx < self ? idx : idx + 1;
              rop3Shell.menu.tab = tab;
              rop3Shell.menu.box.tab = tab;
              canvas.dataset.rop3MenuTab = String(tab);
              return rop3OpenTabLeaf(tab);
            }
            return rop3PreGameSelectTab(act - 15000, `tap:${act}`);
          }
        }
        return undefined;
      },
    };
    hostCtx.policy = (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))();
    rop3Host = createRoP3HostAdapters(hostCtx);
    attachRoP3HostPolicyHelpers(rop3Host, rop3PatchEnabled, rop3OptionCells, ROP3_OPTION_SPEED, () => rop3Shell, () => rop3GameStarted, () => rop3FramePeriodMs);
    rop3BindManualSaveTouch();
    // GameData_getCashSwitch(0) @0x4cf68 -> Cursor_initValue @0x372d8-@0x372fc:
    // the c_d cash lane (event-notice purchase switch 0 = 1, or the slot-4
    // bundle) must seed _isCursorAllert before the run's first Map_loadMap.
    wireRoP3CashCursor(rop3.session, rop3Host.saves);
    rop3SeedNetSurveyAnswers(rop3Host);
    rop3.session.world3CursorMoved = () => {
      if (rop3WorldNav) rop3PublishIdleNav(rop3WorldNav);
    };
    // S08-07: Map_SetEffShake @0x747b4 (not skipping) calls SM_Vibrator(500)
    // @0x747e0..@0x747e4; SM_Vibrator @0x8a8b8 reads the live SM_SetVibrator
    // gate @0x8a048 (option cell 9) and only then MC_mdaVibrator(100, 500)
    // @0x9421c -> AndroidService::vibration. Install the world3 endpoint
    // BEFORE the opening drains (rop3ResetWorldNav adds it again later).
    rop3.session.world3Hooks = { ...(rop3.session.world3Hooks ?? {}), vibrate: rop3WorldVibrate };
    rop3.session.world3Hooks.keyArm = (key) => rop3Session.hudKeyArm(key);

    const rop3RunDriver = createRoP3RunDriver({
      session: rop3Session,
      saves: rop3Host.saves,
      // [P3-S21-10] StartMenu_select only installs lw3 (@0x8ee28); the next
      // host frame runs LoadFrame_Process and its Render (see stageRoP3Opening).
      newGame: () => stageRoP3Opening(),
      // [rop3-parity-lifecycle] initDGameData/initKGameData/EventMgr_initValue
      // (resetRoP3Run); modes 0/3 also zero the ending bank (@0x4d67c str
      // _switchEnd) — the port's endings owner is profile.endings + its
      // envelope, so both are wiped (options kept: the "op" record is separate).
      resetRun: ({ wipeMeta } = {}) => {
        rop3MissionPopDrain(); // keep pushes made by the old run (the queue outlives runs)
        rop3.session.resetRoP3Run();
        // GameFrame_PlaytimeInit @0x4f79c clears only the 64-bit _lPlayTime
        // bank; the +0x68 pause latch survives the reset (loadDataType mode 0
        // never pauses: writeFreshRun folds without pausing).
        rop3PlayClock.runMs = 0;
        rop3Fx.seen = 0; rop3Fx.lastMap = undefined; rop3LeaveFxSeen = 0; rop3PendingMainMenuHandoff = null;
        if (wipeMeta) {
          rop3.session.profile.endings = new Array(rop3.session.profile.endings?.length ?? 4).fill(0);
          try { rop3Host.saves.saveProfile(rop3.session.exportProfile()); } catch (error) {
            canvas.dataset.rop3SaveError = String(error?.message ?? error);
          }
        }
      },
      dgReinit: () => {
        rop3MissionPopDrain();
        rop3.session.resetRoP3Run();
        // GameData_loadDataType mode 2 @0x4e950 runs initDGameData @0x4d87c,
        // which never writes GameFrame+0x68: the pause latch banked by
        // GameMenu_OnMsgOpen @0x59198 survives QuitGame and loader5. Only the
        // bank is re-stamped by PlaytimeStart @0x4fd30 on the way into lw3.
        rop3PlayClock.runMs = 0;
        (() => (typeof resetRop3PlayClockPause === 'function' ? resetRop3PlayClockPause(rop3PlayClock, typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null) : undefined))();
        rop3Fx.seen = 0; rop3Fx.lastMap = undefined; rop3LeaveFxSeen = 0; rop3PendingMainMenuHandoff = null;
      },
      audio: rop3Host.audio,
      title: rop3Host.title,
    });

    // ------------------------------- publishing ------------------------------
    // [rop3-host-r4]
    function publishRoP3RoomStats(room) {
      if (!room) return;
      const d = canvas.dataset;
      d.rop3Sprites = String(room.spritesDrawn ?? room.sprites ?? 0);
      d.rop3Markers = String(room.markers ?? 0);
      d.rop3Parts = String(room.partsDrawn ?? room.markers ?? 0);
      d.rop3Doors = String(room.doors ?? 0);
      const cu = room.closeUp; // [P3-C22] EventMgr_drawCloseUp @0x4684c paint result (or 'none')
      d.rop3CloseUp = cu ? (cu.painted ? `${cu.image}@${cu.x},${cu.y}:${cu.blur}` : `${cu.image}:${cu.reason}`) : 'none';
    }
    function publishRoP3VmState() {
      let snap;
      try { snap = rop3.session.snapshot(); } catch { return; }
      const d = canvas.dataset;
      d.rop3Map = String(snap.mapId);
      d.rop3VmMap = String(snap.mapId);
      const state = snap.error ? 'blocked' : (snap.wait === null ? 'idle' : `wait:${snap.wait}`);
      d.rop3State = state;
      d.rop3VmState = state;
      d.rop3VmIdle = (!snap.error && snap.wait === null && (snap.queue?.length ?? 0) === 0) ? '1' : '0';
      try { const sv = rop3.session.situView(); d.rop3SituState = `${sv.on}:${sv.mode}:${sv.count}`; } catch { /* publish is best-effort */ }
      d.rop3Inventory = JSON.stringify(Array.isArray(snap.inventory) ? snap.inventory : []);
      d.rop3Items = d.rop3Inventory;
      // The switch bank (the case-proof half of the minigame mount): the live
      // _switchEvent bytes serialized straight from the VM run state with no
      // transformation, plus the raw pending request. A case can trust a SUC
      // assertion off this bank because it is the same array resolveMinigame
      // writes before the origin room re-enters.
      try { d.rop3SwitchBank = JSON.stringify(rop3.session.game.swEventBytes ?? []); } catch { /* publish is best-effort */ }
      // [rop3-host-r4]
      try { d.rop3DoorBank = JSON.stringify(rop3.session.game.doorBytes ?? []); } catch { /* publish is best-effort */ }
      try { d.rop3TimelineBank = JSON.stringify(rop3.session.game.timelineBytes ?? []); } catch { /* publish is best-effort */ }
      try { d.rop3PlayTimeMs = JSON.stringify(rop3.session.game.playTimeMs ?? 0); } catch { /* publish is best-effort */ }
      try { d.rop3MiniMapIdx = String(rop3.session.game.miniMapIdx ?? ''); } catch { /* publish is best-effort */ } // [P3-C31] raw _iMiniMapIdx
      try { d.rop3Pending = JSON.stringify(rop3.session.pendingRequest ?? null); } catch { /* publish is best-effort */ }
      if (snap.wait === 'dialogue' && snap.dialogue) {
        d.rop3DialogueState = 'held';
        d.rop3DialogueText = String(snap.dialogue.rawText ?? '');
      } else {
        d.rop3DialogueState = snap.wait === null ? 'idle' : `wait:${snap.wait}`;
      }
    }

    /** [P3-C23] GameFrame_Render @0x51e14: GameFrame_drawGameSituation @0x50ac8
     *  right after drawGameBotUI @0x51e10 (then the (0,7,3) name arm @0x51e24 —
     *  no pixel overlap — and drawTimer @0x51e30). Its ONLY caller is
     *  GameFrame_Render, so the strip lands only on a GameFrame frame
     *  (situView().gameFrame): never under an EventMgr frame (dialogue, select,
     *  popup, close-up, delay/yield/screenFx, title) nor a shell element
     *  (GameMenu / leaves). QuickSave_Render @0x533ac calls GameFrame_Render, so
     *  the in-room save notice repaints it frozen (the VM does not tick there). */
    function paintRoP3SituationFromLoop(lcd, art) {
      const d = canvas.dataset;
      const view = rop3.session.situView();
      if (view.mode === 0) { d.rop3SituPaint = 'situ:off'; return; }
      if (rop3Shell.menu || rop3Shell.leaf) { d.rop3SituPaint = 'situ:shell'; return; }
      if (!view.gameFrame) { d.rop3SituPaint = `situ:event:${view.mode}:${view.count}`; return; }
      const gui = Array.isArray(art?.banks?.[ROP3_HUD_SITU.record]) ? art.banks[ROP3_HUD_SITU.record] : null;
      const unitWidth = gui?.[ROP3_HUD_SITU.unitChild]?.width;
      if (!Number.isInteger(unitWidth) || unitWidth <= 0) {
        d.rop3SituPaint = `situ:missing:${ROP3_HUD_SITU.record}[${ROP3_HUD_SITU.unitChild}]`;
        return;
      }
      const ops = describeHudSituationDraw({ mode: view.mode, count: view.count, unitWidth, lcd });
      const audit = paintRoP3HudBand(renderer.ctx, { suppressed: false, ops, lcd }, art);
      const op = ops[0];
      d.rop3SituPaint = `situ:${view.mode}:${view.count}:${op.x},${op.y}:${op.child}`
        + (audit.missing.length ? `:missing:${audit.missing.join(',')}` : '');
    }

    // [p3-G2] Paint the in-room HUD band from the committed draw plan — the
    //  `GameFrame_drawGameBotUI` @0x50cc8 host side, re-verified word-by-word
    //  for audit hud-band-wrong-arms: the band is drawUIBack(CX,y,1) +
    //  drawUIBack(lcdW,y,2) (mode-1 mirrored 0x16 halves + children 0/1/2/3,
    //  mode-2 right softkey 0x1e @0x50a74 anchor 0x21); the plan derives from
    //  the LIVE display halves and the LIVE 0x16 art (band-gameover-bake-
    //  reference-lcd). Suppression (hud-band-painted-during-dialogue): while
    //  dialogue owns the frame the native runs EventMgr_Render @0x4bfe4
    //  (bl Map_drawMap @0x4c294 + bl EventMgr_drawText @0x4c284 — NO
    //  GameFrame_Render, hence no band); the isSelectPopup gate @0x50cf8
    //  skips ONLY the mode-1 block (the 0x1e arm paints through @0x50d24).
    //  Also the `GameFrame_drawTitle @0x4f978` banner arm (hud-room-title-
    //  banner-missing): while the [em+0x41c] state byte (the VM's
    //  game.titleBannerStep, op62 @0x4fbe0) stands 0..20 the room frame ends
    //  with the blend-3 dim + centred room title at (CX, CY-1)
    //  (@0x4f9b0/@0x4fa10/@0x4fb2c/@0x4fb60-0x4fb78 — @0x63f3c is HF_SetAlpha
    //  per the verifier; [lcdG,#0x4a] is CY per DM_Initialize @0x3f644-64).
    //  A missing i/MGR_GUI record fails closed with the record named; plan
    //  children the staged record does not carry are reported by child in
    //  rop3HudPaint (never remapped, never invented) while the resolvable
    //  ops still paint their real pixels. */
    // GameFrame_drawTitle's sequential banner cell: _cSprTitle+0x40, reset by
    // GameFrame_loadTitleImg @0x4fbe0 (SP_loadSpResS), drawn then
    // post-incremented per rendered native frame @0x4faf0/@0x4fb24. The host
    // can repaint the same VM step several times (rAF between 50 ms frames);
    // hud.js owns the "one advance per native step" rule.
    const rop3TitleBanner = createRoP3TitleBannerCellState();
    async function paintRoP3HudBandFromLoop() {
      const d = canvas.dataset;
      d.rop3SituPaint = 'situ:suppressed'; // [P3-C23] overwritten below when the band path reaches GameFrame_Render's situation draw
      try {
        const stepNow = Number.isInteger(rop3.session.game?.titleBannerStep) ? rop3.session.game.titleBannerStep : -1;
        // GameFrame_drawTitle is reached from EventMgr_Render @0x4c1a0 while
        // the op62 banner owns the element: Map_drawMap + banner only — the
        // room element (and its drawGameBotUI/drawTimer calls @0x51e10/
        // @0x51e30) is NOT the active render callback on those frames.
        const titleOwnsFrame = rop3.session.wait === 'title';
        const decoded = rop3TouchLayouts?.['td/T_D_IG'] ?? null;
        if (!decoded) { d.rop3HudPaint = 'band:no-touch-bank'; return; }
        const wait = rop3.session.wait;
        const midDrawGameFrame = rop3.session._situMidDrawFrame === true && rop3.session.situView().gameFrame === true;
        if (!midDrawGameFrame && wait === 'dialogue') { // EventMgr frame owns it — the native never reaches drawGameBotUI
          d.rop3HudPaint = 'band:suppressed:dialogue';
          return;
        }
        // [P3-C22] a close-up frame is an EventMgr_Render frame: drawCloseUp @0x4c408 blits the full-screen
        // snapshot; GameFrame_drawGameBotUI is reached only from GameFrame_Render @0x51e10 / EventMgr_drawSelect @0x49434.
        // When a cursor OK/edge event started mid-Map_drawMap(1) (@0x51e0c), the active GameFrame_Render still
        // finishes @0x51e10-@0x51e54 before the next frame's EventMgr_Render takes over.
        if (!midDrawGameFrame && rop3.closeUpView?.()) { d.rop3HudPaint = 'band:suppressed:closeUp'; return; }
        // [P3-S21-16] The render owner decides what a frame draws:
        //  - GameFrame_Render @0x51e00 -> Map, drawGameBotUI @0x51e10,
        //    drawGameSituation @0x51e14, the (0,7,3) name arm @0x51e24,
        //    drawTimer @0x51e30, drawTitle @0x51e54;
        //  - EventMgr_drawSelect's own tail @0x49434 -> drawGameBotUI only;
        //  - every other EventMgr_Render @0x4bfe4 frame -> Map + event layers
        //    + drawTitle @0x4c1a0, NO drawGameBotUI / drawGameSituation /
        //    drawTimer anywhere in the renderer.
        const gameFrameOwner = Boolean(rop3.session?.situView ? rop3.session.situView().gameFrame : (midDrawGameFrame || wait === null));
        const selectOwner = !gameFrameOwner && wait === 'select';
        const eventOwner = !gameFrameOwner && !selectOwner;
        const g = rop3.session.game;
        const hero = Number.isInteger(g?.useDataChar) ? g.useDataChar
          : (Number.isInteger(g?.heroChar) ? g.heroChar : 0);
        // [P3-C52] GameData_getCurUserIsHero @0x4c55c: ldrsb _useData+3 (@0x4c570) == ldrsb _iCurPlayerIdx
        // (@0x4c578, 0xb2d04) -> 1; GameFrame_Render's drawUIBack(0, 7, 3) @0x51e24 then skips the whole
        // name arm (@0x50754 bl, @0x5075c bne 0x507cc): icon child 2 + getCharName + DrawOutlineText.
        const actorS8 = (hero << 24) >> 24;
        const heroS8 = ((Number.isInteger(g?.heroChar) ? g.heroChar : 0) << 24) >> 24;
        const curUserIsHero = actorS8 === heroS8;
        d.rop3HudNameGate = curUserIsHero ? 'hero' : `actor:${actorS8}`;
        const lcd = {
          CX: canvas.width >> 1, CY: canvas.height >> 1,
          W: canvas.width, H: canvas.height,
          dpy: (canvas.height - 310) >> 1, // Map_initVar DPY (cursor3.js ROP3_DP)
        };
        const art = await ensureRoP3HostArt();
        // [p3-G2] GameFrame_Render @0x51e40-54 / EventMgr_Render @0x4c190-1a0:
        // banner bit-7 gate then tail-b GameFrame_drawTitle @0x4f978 (the VM
        // owns the state byte). It is the one layer BOTH owners draw.
        const paintBanner = () => {
          const step = stepNow;
          if (step >= 0) {
            // GameFrame_loadTitleImg @0x4fc44-58; SP_loadSpResS resets cell word (+0x40).
            // Repaint keeps cell; only new native step advances (@0x4fb20-24).
            const cell = rop3TitleBannerDrawCell(rop3TitleBanner, step);
            const roomTitle = rop3ShellCatalog(getRoP3RoomTitleNative, rop3MiniMapIdxS8(g));
            const floor = miniMapFloor(rop3MiniMapIdxS8(g));
            const bannerOps = describeHudTitleBannerDraw({ step, roomTitle, lcd, floor, cell, policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() });
            const bannerAudit = paintRoP3HudTitleBanner(renderer.ctx, bannerOps, art, { policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() });
            const spriteImage = bannerAudit.images.find((i) => i.kind === 'sprite');
            commitRoP3TitleBannerCell(rop3TitleBanner, step, spriteImage?.drawnCell ?? cell);
            d.rop3TitlePaint = `banner:${step}:${spriteImage?.drawnCell ?? cell}:${bannerAudit.painted}ops`
              + (bannerAudit.missing.length ? `:missing:${bannerAudit.missing.join(',')}` : '');
          } else {
            commitRoP3TitleBannerCell(rop3TitleBanner, -1, 0);
            d.rop3TitlePaint = 'banner:off';
          }
        };
        if (eventOwner) {
          // The title-owned op62 banner is an EventMgr frame: no gameplay strip.
          d.rop3HudPaint = `band:suppressed:${wait ?? 'event'}`;
          paintRoP3SituationFromLoop(lcd, art); // publishes situ:event:... and draws nothing
          d.rop3ClockPaint = `strip:suppressed:${wait ?? 'event'}`;
          paintBanner();
          return;
        }
        const gui = Array.isArray(art?.banks?.['i/MGR_GUI']) ? art.banks['i/MGR_GUI'] : null;
        const frame16 = gui ? (gui[0x16] ?? null) : null;
        const plan = describeHudBandDraw({
          decodedIG: decoded,
          charName: rop3ShellCatalog(getCharName, hero),
          curUserIsHero,
          barHeight: Number.isInteger(frame16?.height) ? frame16.height : null, // Gbm_getHeight(bank,0x16) @0x50cf0 — LIVE art
          frameWidth: Number.isInteger(frame16?.width) ? frame16.width : null, // Gbm_getWidth(bank,0x16) @0x50830
          selectPopupOpen: wait === 'select', // @0x50cf8/0x50d0c — skips the mode-1 block only
          lcd,
        });
        if (plan.suppressed) { d.rop3HudPaint = `band:suppressed:${plan.reason ?? 'select'}`; return; }
        const audit = paintRoP3HudBand(renderer.ctx, plan, art);
        d.rop3HudPaint = `band:${audit.painted}ops${audit.missing.length ? `:missing:${audit.missing.join(',')}` : ''}`;
        paintRoP3SituationFromLoop(lcd, art); // [P3-C23] @0x51e14 — after the band (@0x51e10), before drawTimer (@0x51e30)
        if (gameFrameOwner) {
          // drawTimer @0x51e30: live display halves + DPY; clockFrame from tick (S18-13).
          const clockFrame = rop3.session.timerHudFrame && rop3.session.timerHudFrame.tickSeq === rop3.session._tickSeq
            ? rop3.session.timerHudFrame
            : null;
          const clockAudit = paintChapterClock(renderer.ctx,
            describeChapterClock(g, lcd, wait, clockFrame, { policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() }), art);
          d.rop3ClockPaint = `strip:${clockAudit.painted}ops`
            + (clockAudit.missing.length ? `:missing:${clockAudit.missing.join(',')}` : '');
        } else {
          // EventMgr_drawSelect @0x49434: drawGameBotUI only — drawTimer
          // @0x5129c has no caller outside GameFrame_Render/MiniGame_Render.
          d.rop3ClockPaint = `strip:suppressed:${wait}`;
        }
        paintBanner();
      } catch (error) {
        d.rop3HudPaint = String(error?.message ?? error).slice(0, 200);
      }
    }
    // [rop3-host-r4]
    let rop3DialogueBlinkFrame = 0; // MainFrame-parity 50 ms slice twin for the next-page marker blink
    // [p3-G2] frame painter for the room + dialogue: the typewriter
    // (audit dialogue-typewriter-missing) types the LIVE parked page inside
    // boot.paintDialogue (one glyph per paint = one EventMgr frame, @0x48314),
    // so the pump's `rop3PaintRoomAndDialogue(text)` call needs no change:
    // when the caller omits the dialogue shape it is resolved from
    // session.dialogue so the @0x48874 per-mode box arms are never bypassed
    // (audit dialogue-mode-y-arms-unwired). `revealed` stays the explicit
    // pure-parameter override for oracles.
    // `advance:false` / `animate:false` = INPUT-ONLY repaint: EventMgr_KeyPressed @0x4964c and
    // MainFrame_KeyPressed @0x6da88 mutate only (keyPressedInTextBox @0x48c88
    // reveal, @0x48c84 initTextBox close); they never call Render/camera/particle
    // processing, so this paint replays the last native frame's room state and
    // the next timer frame advances it once.
    async function rop3PaintRoomAndDialogue(text, { page = 0, mode = null, opcode = undefined, battleFace = undefined, charId = undefined, revealed = null, elapsedMs = null, advance = true, animate = true } = {}) {
      // [battle staging] EventMgr_battleStart @0x4a0ec creates the i/MGR_BATTLE
      // bank synchronously (Gbm_CreateGbmData @0x4a118), so the guest's first
      // battle dialogue frame always has resident art. The browser fetch
      // settles here — before the room commits or the box advances — and a
      // retired owner paints nothing at all (no flag, no writes).
      // MainFrame_HideNotify @0x6e5f4 stops the timer (@0x6e624) and suspends
      // (@0x6e628) with no pending continuation, so a hide (or a boot/menu
      // owner change) during the fetch retires this frame the same way: the
      // live host owner rides the staging callback and is rechecked before
      // any frame flag or canvas/draw-state change.
      if (text && typeof rop3.prepareBattleArt === 'function') {
        const stageMenu = (typeof rop3Shell !== 'undefined' && rop3Shell) ? (rop3Shell.menu ?? null) : null;
        const stageLeaf = (typeof rop3Shell !== 'undefined' && rop3Shell) ? (rop3Shell.leaf ?? null) : null;
        const stageCurrent = () => (typeof gate === 'undefined' || gate.isCurrent(token))
          && (typeof rop3AppHidden === 'undefined' || !rop3AppHidden)
          && (typeof rop3Shell === 'undefined' || !rop3Shell
            || ((rop3Shell.menu ?? null) === stageMenu && (rop3Shell.leaf ?? null) === stageLeaf));
        if ((await rop3.prepareBattleArt({ isCurrent: stageCurrent })) !== true) return;
      }
      rop3WaitFrameRepainted = true; // EventMgr_Render frame: overlays ride on top (rop3PaintWaitOverlays)
      const room = await (animate
        ? rop3.renderRoom({ animate: true, eventTop: !text, closeUp: true, advanceToken: rop3.session?._hostFrameSeq ?? 0 })
        : rop3.renderRoom({ animate: false, eventTop: !text, closeUp: true, advanceToken: rop3.session?._hostFrameSeq ?? 0 }));
      publishRoP3RoomStats(room);
      if (text) {
        const live = rop3.session.wait === 'dialogue' ? rop3.session.dialogue : null;
        const effMode = mode ?? live?.mode ?? 0;
        const effOpcode = opcode === undefined ? (live?.opcode ?? null) : opcode;
        const effBattle = battleFace === undefined ? (live?.battleFace === true) : battleFace;
        const effChar = charId === undefined ? (live?.charId ?? rop3.dialogueNameId?.() ?? null) : charId; // op52/56 speaker tag
        // Blink phase: a host 50 ms-slice counter (MainFrame parity) advances
        // per dialogue paint; the marker only lands on full pages with more.
        const frameNo = rop3DialogueBlinkFrame;
        if (animate) rop3DialogueBlinkFrame = (rop3DialogueBlinkFrame + 1) % 10;
        const name = Number.isInteger(effChar) ? rop3ShellCatalog(getCharName, effChar) : null;
        // [rop3-parity-faces] stage the op49/50 face art; the name box resolves
        // its own source (ItemData_getCharName / t/T_GAME, EventMgr_drawNameBox @0x47200).
        await rop3.prepareDialogueFaces?.();
        const nameOf = (src) => (src?.kind === 'char' ? rop3ShellCatalog(getCharName, src.id) : (rop3.pack3?.contentJson?.textBanks?.['t/T_GAME']?.entries?.[src?.index] ?? null));
        const view = rop3.paintDialogue(text, {
          revealed, page, mode: effMode, opcode: effOpcode, battleFace: effBattle, frameNo, name, nameOf,
          animate,
          advance: animate && advance, advanceToken: rop3.session?._hostFrameSeq ?? 0,
        });
        canvas.dataset.rop3DialogueOrigin = view?.origin ? `${view.origin.x},${view.origin.y}` : 'none';
        canvas.dataset.rop3DialogueBackdrop = view?.backdrop ? `${view.backdrop.x},${view.backdrop.y},${view.backdrop.w},${view.backdrop.h}` : 'none';
        canvas.dataset.rop3DialogueMarker = view?.marker ? (view.marker.visible ? `on:${view.marker.cells}` : 'off') : 'none';
        canvas.dataset.rop3DialoguePitch = String(view?.lineHeight ?? '');
        canvas.dataset.rop3DialogueReveal = Number.isInteger(view?.revealed)
          ? `${view.revealed}:${view.revealComplete ? 'full' : 'typing'}` : 'none';
        rop3.paintEventTop?.({ animate, advance: animate, advanceToken: rop3.session?._hostFrameSeq ?? 0 }); // EventMgr_Render @0x4c1b8 / @0x4c244 over drawText
      }
      await paintRoP3HudBandFromLoop();
    }
    // [rop3-host-r4]
    /** Room render that keeps the HUD band live: EVERY room repaint ends
     *  with the drawGameBotUI band, so no render path (pump transitions,
     *  run landings, terminal refreshes, minigame exits) can leave rows
     *  y370..400 black. Dialogue text is NOT painted here — pass text via
     *  rop3PaintRoomAndDialogue instead. */
    async function rop3RenderRoomWithBand({ advance = true } = {}) {
      // S13-03: LoadFrame_Render @0x6d77c checks _iLoadingImage (0x6d798) and returns immediately for kind 4 without drawing.
      if (rop3.session?.wait === 'loader') return null;
      // `advance:false` = the closing repaint of an owner whose own frame already ran MainFrame_Process
      // (GameMenu_Close / QuickMenu_Close / MiniMap close -> GameFrame_SetElementFunc): the draw happens,
      // the shared MainFrame word is not stepped a second time (renderRoom stepClock:false).
      const room = advance !== false
        ? await rop3.renderRoom({ animate: true, closeUp: true, advanceToken: rop3.session?._hostFrameSeq ?? 0 }) // [P3-C22] EventMgr drawCloseUp
        : await rop3.renderRoom({ animate: true, closeUp: true, advanceToken: rop3.session?._hostFrameSeq ?? 0, stepClock: false });
      publishRoP3RoomStats(room);
      if (room?.closeUp?.painted) rop3WaitFrameRepainted = true; // overlays ride the close-up frame
      await paintRoP3HudBandFromLoop();
      return room;
    }
    async function refreshRoP3RoomAfterTerminal() {
      try {
        // [P3-C20] The terminal free (freeGameOver @0x43548 / freeStaff @0x46120)
        // resumes the parked tail IN PLACE. That tail's own waits belong to the
        // player: every shipped op18 tail parks a manual op55 hint (dwell byte 1 ->
        // @0x4a79c/@0x4a7a8 -> [em+0x7c]=1 @0x4a5f4, BUSY @0x49f1c/@0x49ff4).
        // Native frame order (EventMgr_Render @0x4c024): tickEvent executes the
        // tail (@0x4bf6c) BEFORE the draw branches, so a resumed text box
        // paints in THIS same render (drawText @0x4c284) — room, dialogue and
        // HUD together, never room/HUD alone. While skip holds, Render
        // returns after tickEvent with no draw at all (@0x4c034-@0x4c03c).
        rop3.syncSceneFromVm();
        rop3Fx.lastMap = rop3.session.mapId;
        rop3ResetWorldNav();
        const live = rop3.session.snapshot();
        if (live.skipping === true) {
          // The skip arm owns progress; the black frame holds (no draw).
        } else if (live.wait === 'dialogue' && live.dialogue?.rawText
          && typeof syncRoP3DialoguePaging === 'function'
          && typeof rop3PaintRoomAndDialogue === 'function') {
          syncRoP3DialoguePaging(live);
          await rop3PaintRoomAndDialogue(live.dialogue.rawText, {
            page: rop3DialoguePaging.pageIndex,
            mode: live.dialogue?.mode ?? 0,
            opcode: live.dialogue?.opcode ?? null,
            battleFace: live.dialogue?.battleFace === true,
            charId: live.dialogue?.charId ?? null,
          });
        } else {
          await rop3RenderRoomWithBand();
        }
        publishRoP3VmState();
      } catch (error) {
        canvas.dataset.rop3HostError = String(error?.message ?? error);
      }
    }

    // ---- minigame mount: minigames/index.js create, minigame.js paint, input route ----
    // Shape of the RoP2 mount (mountRoP2Minigame): the VM parks on
    // wait='minigame' (op23 two-stage request with pendingRequest
    // {slot,backImgIdx}); the host creates the slot through the session seam
    // (persisted-answer / rng ctx, or the contract throws BY DESIGN), attaches
    // the slot's td/T_D_MG stu page(s), paints the MiniGame_Render frame,
    // routes canvas taps (stu act codes) and the native key path into
    // stepMiniGame, and resolves the module's OWN verdict through
    // resolveMinigame (the slot's OWN SUC/FAIL bit + origin re-entry).
    // Audio stays in ui/rop3/audio.js (enter/pop/exit handled events).
    // The exit path is native-only: the INTRO/RESULT popup gate (OK/CLR)
    // plus each family's own CLR arm (peek/grasp/puzzle give-ups, all
    // silent 0xff slots) — no quit button exists natively and none is
    // invented here.
    let rop3Mini = null; // { slot, state, art, stu, clockMs, env, sfxSent }
    // v6 touch admission (mid 197 @0x3c878): a touch UP is delivered only
    // for a tracked DOWN. The Release hold answers a pointer UP/CANCEL,
    // hide, or resize only while a touch press is tracked; a bare UP is
    // dropped (it must never clear a keyboard-created hold).
    const rop3Gesture = createGestureGate();
    let rop3HostBoundary = null;
    let rop3ResumePending = false;
    const rop3InputLive = () => hostKeyDeliveryAllowed(rop3AppHidden, gate.isCurrent(token))
      && !(typeof rop3ResumePending !== 'undefined' && rop3ResumePending);
    function rop3DeliverTouchUp(entry) {
      let delivered = false;
      // MainFrame_PointRelease @0x6db38-0x6db70: touch release is delivered strictly
      // to the active owner; if _isInKeyReleasedMenu is set, it releases only the four
      // vertical direction codes (-1, -2, 0x32, 0x38). Horizontal codes survive.
      const isVertical = (k) => k === -1 || k === -2 || k === 0x32 || k === 0x38;
      if (rop3Mini) {
        if (rop3Mini.state?.family === 'Release') {
          // [S14-02] MainFrame_setTouchReleaseTime @0x6e32c: 0x6e348-0x6e358 reads
          // signed _tReleaseX and returns while it is > 0, so only the first
          // admitted UP since MainFrame_initTouchPoint reaches MiniGame_KeyReleased
          // @0x78ce8 (0x6e39c). The UP is still consumed by the gesture gate.
          if ((rop3Mini.touchReleaseX | 0) > 0) return true;
          rop3Mini.touchReleaseX = Number.isFinite(entry?.x) ? entry.x : 0;
          rop3MiniStep({ type: 'keyup', key: ROP3_MG_KEY.OK, pointerId: entry?.id });
          delivered = true;
        }
        return delivered;
      }
      if (typeof rop3Shell !== 'undefined' && rop3Shell?.collection) {
        if (typeof rop3CollHold !== 'undefined' && rop3CollHold && isVertical(rop3CollHold.key)) {
          rop3CollKeyRelease();
          delivered = true;
        }
        return delivered;
      }
      if (typeof rop3Shell !== 'undefined' && rop3Shell?.leaf?.nb) {
        if (typeof rop3NbHold !== 'undefined' && rop3NbHold && isVertical(rop3NbHold.key)) {
          rop3NbKeyRelease();
          delivered = true;
        }
        return delivered;
      }
      return delivered;
    }
    function rop3ReleaseTrackedTouchHold(event = null) {
      const loaderPending = typeof rop3PendingMainMenuHandoff === 'string' && rop3PendingMainMenuHandoff.length > 0;
      if (loaderPending) return false; // LoadFrame MainFrame_Null release owner
      if (event) {
        const result = rop3Gesture.pointerUp(event);
        return result.deliver && rop3InputLive()
          ? rop3DeliverTouchUp({ id: event.pointerId ?? 1, x: result.x, y: result.y }) : false;
      }
      const entries = rop3Gesture.cancel();
      for (const entry of entries) rop3DeliverTouchUp(entry);
      return entries.length > 0;
    }
    function mountRoP3Minigame() {
      if (rop3Mini) return;
      const pending = rop3.session.pendingRequest;
      if (!pending || pending.type !== 'minigame') return;
      const slot = pending.slot;
      let state = null;
      let createCtx = null;
      try {
        createCtx = rop3Session.minigameCreateCtx(slot); // answer (0/1) + rng (2/3/4/5/11) or the contract throws BY DESIGN
        // MiniGame_Render reads _iBackImgIdx, Map_getDPY ((lcdH-310)>>1) and
        // Map_getShowY of the ORIGIN room; the shipped build is a touch phone.
        createCtx.backImgIdx = Number.isInteger(pending.backImgIdx) ? pending.backImgIdx : -1;
        createCtx.dpy = (400 - 310) >> 1;
        createCtx.showY = Number.isInteger(rop3WorldNav?.view?.showY) ? rop3WorldNav.view.showY : createCtx.dpy;
        createCtx.touch = 1;
        state = createRoP3MiniGame(slot, createCtx);
        if (state && typeof state === 'object' && typeof rop3PatchPolicy !== 'undefined') state.policy = rop3PatchPolicy;
      } catch (error) {
        canvas.dataset.rop3MiniError = String(error?.message ?? error);
        return;
      }
      let stu = null;
      try {
        const decoded = rop3TouchLayouts?.['td/T_D_MG'] ?? null;
        if (!decoded) throw new Error('rop3 minigame: decoded td/T_D_MG bank missing (tap seam unavailable)');
        stu = createRoP3Stu();
        stu.initWithResource(decoded);
        const pages = rop3MiniStuPages(slot); // unknown slot THROWS (fail closed)
        stu.setPage(pages.set[0]);
        for (const extra of pages.attach) stu.attachPage(extra);
      } catch (error) {
        canvas.dataset.rop3MiniError = String(error?.message ?? error);
        stu = null; // keys still play; taps need the zone bank
      }
      rop3Mini = {
        slot, state, art: null, stu, sfxSent: false,
        // [P3-C40] LoadFrame_Process owns input/frames until MiniGame_LoadRes returns (@0x6d94c -> b LoadFrame_Finalize @0x6d944 -> MiniGame_SetElementFunc @0x6d87c)
        loading: true,
        clockMs: Number.isFinite(createCtx?.nowMs) ? createCtx.nowMs : 0,
        env: rop3MiniRoomEnv(),
        // [S14-02] MainFrame_initTouchPoint @0x6e1d8 writes -1 to the signed
        // press/release X latches (0x6e218-0x6e224); MiniGame_SetElementFunc
        // @0x7d418 installs the PointTime callbacks for ids 8/9.
        touchPointX: -1,
        touchReleaseX: -1,
        loaderHidden: false,
        clearIdleRelease() {
          if (rop3Mini && rop3Mini.touchReleaseX >= 0 && typeof rop3PatchEnabled === 'function' && rop3PatchEnabled('ROP3-B12', 'rop3MiniStep:idleClear')) {
            rop3Mini.touchReleaseX = -1;
          }
        },
      };
      const mini = rop3Mini;
      const d = canvas.dataset;
      d.rop3MiniSlot = String(slot);
      d.rop3MiniFamily = String(state.family);
      d.rop3MiniOutcome = '';
      d.rop3MiniDone = '0';
      d.rop3MiniError = '';
      d.rop3MiniLoad = 'loading';
      publishRoP3MiniState();
      publishRoP3VmState();
      try { rop3Host.audio.handle({ type: 'minigame', phase: 'enter' }); } catch { /* reducer */ }
      ensureRoP3MiniArt(slot, pending)
        .then((art) => {
          if (typeof warmRoP3MinigameArt === 'function') { try { warmRoP3MinigameArt(art); } catch { /* decode is an optimisation only */ } }
          if (rop3Mini !== mini) return; // unmounted / remounted meanwhile
          rop3Mini.art = art;
          rop3Mini.loading = false; // LoadFrame_Finalize: MiniGame_SetElementFunc owns keys/touch/frames from here
          // [S14-02] MainFrame_ElementPointTime @0x6e244 runs
          // MainFrame_initTouchPoint @0x6e1d8 when the PointTime handlers are
          // installed at Finalize: any tap that landed behind the loader is
          // discarded, so the first post-load DOWN is admitted.
          rop3Mini.touchPointX = -1;
          rop3Mini.touchReleaseX = -1;
          rop3Mini.wallPendingMs = undefined; // the minigame clock starts at Finalize: the load time is never charged
          canvas.dataset.rop3MiniLoad = 'ready';
        })
        .catch((error) => {
          canvas.dataset.rop3MiniError = String(error?.message ?? error);
          // Fail open on INPUT only (the port's "keys still play" stance for a missing tap bank): a broken art
          // fetch must not soft-lock the parked script; the painter keeps publishing the missing art.
          if (rop3Mini === mini) { rop3Mini.loading = false; canvas.dataset.rop3MiniLoad = 'failed'; }
        });
    }
    function publishRoP3MiniState() {
      if (!rop3Mini) return;
      const s = rop3Mini.state;
      const view = {
        slot: s.slot, family: s.family, popup: s.popup, done: !!s.done, success: !!s.success,
      };
      for (const key of ['gauge', 'combo', 'attempts', 'cursor', 'held', 'count', 'armed', 'variant']) {
        if (typeof s[key] === 'number' || typeof s[key] === 'boolean') view[key] = s[key];
      }
      if (s.timer) view.timerMs = rop3MiniTimerRemaining(s);
      canvas.dataset.rop3MiniState = JSON.stringify(view);
      // The live zone bank the case taps: attached stu pages with act codes
      // and origin-relative rects (logical point = page origin + rect).
      try {
        const stu = rop3Mini.stu;
        canvas.dataset.rop3MiniStu = stu ? JSON.stringify({
          pages: stu.attachedPages,
          zones: stu.attachedPages.flatMap((id) => {
            const page = stu.page(id);
            return page.zones.map((z) => ({ act: z.act, x1: z.x1, y1: z.y1, x2: z.x2, y2: z.y2, ox: page.originX, oy: page.originY }));
          }),
        }).slice(0, 4000) : 'no-stu';
      } catch { /* publish is best-effort */ }
    }
    // [p3-G4] Popup-card strings: public/assets3/linked-text.json stages both
    // t/T_MINI (bank 4, 70 entries) and t/T_TOUCH_MINI (bank 0xb for the
    // shipped touch build `_isTouchPhone = 1` per MiniGame_DrawPopUp @0x7adec).
    // Feed the staged entries to the painter and paint the intro/result cards; the
    // INTRO/RESULT OK gate itself is the model's PopKeyProc @0x7d5d4 twin
    // (minigames/index.js). Fail closed: a missing/malformed bank leaves
    // texts null and paintRoP3MiniFrame strips the card op as before.
    let rop3MiniTexts = null; // cached { 't/T_MINI': true, entries }
    function parseRoP3MiniTexts(json) {
      if (!json || json.format !== 'roomofprey3-linked-text-v1') {
        throw new Error('rop3 minigame texts: unexpected linked-text.json format');
      }
      // MiniGame_LoadMiniGame @0x7d0c4 loads t/T_MINI as bank 4 and
      // t/T_TOUCH_MINI as bank 0xb; DrawPopUp @0x7adec reads bank 0xb on the
      // shipped touch build (_isTouchPhone = 1).
      const out = {};
      for (const name of ['t/T_MINI', 't/T_TOUCH_MINI']) {
        const bank = json.banks?.[name];
        if (!bank || !Number.isInteger(bank.count) || !Array.isArray(bank.entries) || bank.entries.length !== bank.count) {
          throw new Error(`rop3 minigame texts: ${name} bank malformed`);
        }
        out[name] = bank.entries.map((entry, i) => {
          if (!entry || entry.id !== i || typeof entry.text !== 'string') throw new Error(`rop3 minigame texts: ${name} entry ${i} malformed`);
          return entry.text;
        });
      }
      return out;
    }
    async function ensureRoP3MiniArt(slot, pending) {
      const manifest = rop3.pack3.manifest;
      const images = {};
      async function loadRecord(name) {
        const record = manifest.recordByName.get(name);
        if (!record) throw new Error(`rop3 minigame art: missing manifest record ${name}`);
        const list = [];
        for (const id of record.imageIds ?? []) {
          const image = manifest.imageById.get(id);
          list.push(image ? await renderer.loadImage(image.src, image.format) : null);
        }
        images[name] = list;
        return list;
      }
      await loadRecord(artRecordRoP3(slot)); // slot panel (all children; the painter validates sizes)
      await loadRecord('i/MGR_MINI_POP'); // popup card chrome
      await loadRecord('i/MGR_TIMER'); // countdown strip (timed slots + the press/release render path)
      await loadRecord('i/MGR_GUI'); // _cGUIImage: the back button child 0x1c (slots 1/10/11/12)
      const roomName = rop3MiniRoomEnv().roomImage;
      if (roomName && manifest.recordByName.get(roomName)) await loadRecord(roomName); // ctx+0x30 room image
      const back = Number.isInteger(pending?.backImgIdx) ? pending.backImgIdx : -1;
      if (back !== -1) await loadRecord(imbRecordRoP3(back)); // room imb backdrop (slot 7 parks with −1: skipped)
      const sprites = {};
      const spriteImages = {};
      if (slot >= 6 && slot <= 9) {
        // Button sprite s/SPR_MINI_06_1 over the i/MGR_MINI_06_1 cell bank
        // (PRESS_SPRITE_RECORD; the same sprite+atlas split as the RoP2 mount).
        const raw = (rop3.pack3.spritesJson?.sprites ?? []).find((item) => item.name === 's/SPR_MINI_06_1' && item.payloadHex);
        if (!raw) throw new Error('rop3 minigame art: missing sprite payload s/SPR_MINI_06_1');
        sprites['s/SPR_MINI_06_1'] = parseSpriteRecord3(Uint8Array.from(String(raw.payloadHex).match(/../g) ?? [], (h) => Number.parseInt(h, 16)), raw.name);
        await loadRecord('i/MGR_MINI_06_1');
        spriteImages['s/SPR_MINI_06_1'] = images['i/MGR_MINI_06_1'];
      }
      // [p3-G4] t/T_MINI IS staged (public/assets3/linked-text.json, 70
      // entries) — read it once and hand the painter its strings; a failed
      // read degrades to texts = null (card op stripped, absence published),
      // never to invented strings.
      if (!rop3MiniTexts) {
        try {
          rop3MiniTexts = parseRoP3MiniTexts(await fetchJson('linked-text.json'));
        } catch (error) {
          canvas.dataset.rop3MiniTextError = String(error?.message ?? error);
          rop3MiniTexts = null;
        }
      }
      return {
        images, banks: images, sprites, spriteImages,
        texts: rop3MiniTexts,
        font: rop3HostArt?.font ?? null,
      };
    }
    /** Map_loadMapImage @0x76f78 of the origin room: ids 0x11/0x21/0x26 load
     *  0x10/0x20/5 mirrored (DM_ConvertImageMirror 8); 3/13/0x30 are
     *  GM_LoadDoubleImage (row + mirrored row, painted by the minigame painter). */
    function rop3MiniRoomEnv() {
      const scene = rop3.pack3.scenario?.byScene?.get(rop3.session.mapId);
      const id = Number.isInteger(scene?.imageId) ? scene.imageId : null;
      if (id === null) return { roomImage: null, roomMirror: 0 };
      const remap = { 0x11: 0x10, 0x21: 0x20, 0x26: 5 }[id];
      // 3 / 0xd / 0x30: GM_LoadDoubleImage @0x5c6a4 (@0x76fe8-0x77004, @0x77054):
      // each row is the record row followed by its horizontal mirror (2W wide).
      return { roomImage: `mt/IMG_M_${String(remap ?? id).padStart(2, '0')}`, roomMirror: remap === undefined ? 0 : 8,
        roomDouble: id === 3 || id === 0xd || id === 0x30 };
    }
    function rop3MiniTextFn(bank, idx) {
      return rop3MiniTexts?.[bank === 0xb ? 't/T_TOUCH_MINI' : 't/T_MINI']?.[idx] ?? '';
    }
    /** The native host seam: MiniGame_KeyPressed / KeyReleased at the event,
     *  the touch act code for the next frame's checkTouchPoint, and one
     *  MiniGame_Render frame per pump tick (Process → KeyProc → draw). */
    function rop3MiniStep(input) {
      if (!rop3Mini) return;
      // [P3-C40] LoadFrame_SetElementFunc @0x6d6f4: MainFrame_NullKey (GOT 0x3c0 -> @0x6dadc, `bx lr`) is the
      // press AND release handler (@0x6d704/@0x6d724) until Finalize: drop the input, never latch it.
      if (rop3Mini.loading === true) { canvas.dataset.rop3MiniInput = `loader:${input.type}`; return 'loader'; }
      const before = rop3Mini.state.sfxCount | 0;
      const popupBeforeStep = rop3Mini.state.popup;
      const doneBeforeStep = rop3Mini.state.done === true;
      // Host input queue mirrors the native event order: MiniGame_KeyPressed
      // @0x7d720 at the event and MiniGame_KeyReleased @0x78ce8 at the UP
      // (MainFrame_KeyReleased @0x6dab0). A press+release between two frames
      // clears _iKeyCode before the next MiniGame_KeyProc @0x7d774.
      // [S13-01 / S18-06] MiniGame_KeyPressed @0x7d720 -> Press_KeyProc ->
      // PopKeyProc @0x7d5d4/@0x7d6b4 -> TimerPause(0) @0x790f8/@0x79134 samples
      // MC_knlCurrentTime at the event instant: compute event time including
      // the signed wall tail since the last pump so the countdown deadline
      // anchors to the actual key event.
      if (input.type === 'key') {
        const wallNow = typeof rop3WallNow === 'function' ? rop3WallNow() : Date.now();
        const wallLast = typeof rop3PumpWallLastMs === 'number' ? rop3PumpWallLastMs : 0;
        const wallTail = (() => (typeof clampRoP3ClockDelta === 'function' ? clampRoP3ClockDelta(wallLast ? wallNow - wallLast : 0, typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null) : (wallLast ? wallNow - wallLast : 0)))();
        const eventNowMs = Number.isFinite(input.nowMs)
          ? input.nowMs
          : rop3Mini.clockMs + Math.floor(rop3Mini.wallPendingMs || 0) + wallTail;
        rop3Mini.state = rop3MiniKeyPressed(rop3Mini.state, input.key, eventNowMs);
      }
      else if (input.type === 'keyup') {
        // [S14-03] MainFrame_KeyReleased @0x6dab0 invokes the installed
        // MiniGame_KeyReleased @0x78ce8 directly; 0x78d08-0x78d18 clears
        // _lMouseCTime and writes -9999 to _iKeyCode AT THE EVENT, for every
        // minigame id. A key pressed and released between two frames never
        // reaches MiniGame_KeyProc @0x7d774.
        rop3Mini.state = rop3MiniKeyReleased(rop3Mini.state);
      } else if (input.type === 'touch') rop3Mini.state = rop3MiniTouch(rop3Mini.state, input.act);
      else {
        // ORIGINAL-BUG P3-S14-R2-01: MiniGame_Process @0x7dd74 calls checkTouchPoint (tail initTouchPoint @0x7d1d4) only for a pending act or _tPointX >= 0, so an idle frame keeps _tReleaseX and the next short tap's UP is dropped.
        const consumeTouch = rop3Mini.state.pendingAct !== -1 || rop3Mini.state.pendingTouch === true;
        rop3Mini.state = rop3MiniFrame(rop3Mini.state, input.nowMs, rop3MiniTextFn).state;
        if (consumeTouch) {
          rop3Mini.touchPointX = -1;
          rop3Mini.touchReleaseX = -1;
        }
        rop3Mini.clearIdleRelease?.();
      }
      const s = rop3Mini.state;
      // [SB-03/P3-C04] MiniGame_SetPop @0x7b268 banks the room clocks at the
      // transition instant (RTimerPause(1) @0x7b2a4 + TimerPause(1) @0x7b2ac
      // BEFORE the popup byte store @0x7b2c8): the PLAY interval up to a
      // result popup belongs to the chapter/R clocks, and the dwell behind
      // the popup never accrues. A key-driven exit (Grasp/Puzzle CLR) ends
      // the minigame inside this step — resolveRoP3Minigame below unmounts
      // synchronously — so the pending wall time is banked NOW, at the
      // transition instant, never deferred into the result dwell.
      // (The popup literal is contract POPUP.PLAY, minigames/contract.js;
      // rop3MiniStep is also extracted by audit hosts that bind no POPUP
      // table, so the constant is not referenced here.)
      //
      // [S13-07] The SAME pause runs at every done exit: MiniGame_ExitMiniGame
      // @0x7d538 calls RTimerPause(1) @0x7d578 and TimerPause(1) @0x7d580
      // BEFORE _mapToLoad @0x7d598 and LoadFrame_setLoadWhat(4) @0x7d5a0, so
      // the interval up to the acknowledgement (including the unsliced pump
      // remainder between the last card frame and the OK, and a result card
      // whose clocks a hide/show resumed) is banked once and both clocks are
      // frozen through the loader. A result-card ack leaves popup === result,
      // so the old play-only predicate missed it; `s.done` alone catches both
      // the PLAY->done and the result->done arms without double-banking.
      if (!doneBeforeStep && (s.done || (popupBeforeStep === 'play' && s.popup !== 'play'))) {
        // Bank at the SetPop / ExitMiniGame instant (@0x7b2a4 / @0x7d578),
        // BEFORE resolveRoP3Minigame unmounts below: the VM bank lane
        // accrues only clocks actually running (a load-paused clock banks
        // zero) and never polls. A tick step's frame interval is the
        // slice's roomMs (already consumed there); a key/touch step banks
        // the still-unconsumed pending room wall time at the key instant.
        let bankMs = 0;
        if (input.type === 'tick') {
          const rMs = Number.isFinite(input.roomMs) ? input.roomMs : input.roomWallMs;
          bankMs = Number.isFinite(rMs) ? rMs : (Number.isFinite(input.wallMs) ? input.wallMs : 0);
        } else {
          // Key or touch step: bank and consume the ROOM pending (+ pause boundary)
          const wallNow = typeof rop3WallNow === 'function' ? rop3WallNow() : Date.now();
          const wallLast = typeof rop3PumpWallLastMs === 'number' ? rop3PumpWallLastMs : 0;
          const boundaryMs = (() => (typeof clampRoP3ClockDelta === 'function' ? clampRoP3ClockDelta(wallLast ? wallNow - wallLast : 0, typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null) : (wallLast ? wallNow - wallLast : 0)))();
          // SetPop @0x7b268 leaves playtime running: preserve the boundary
          // consumed by the room pause so the next pump still counts it.
          rop3PlayWallPendingMs = (typeof rop3PlayWallPendingMs === 'number' && Number.isFinite(rop3PlayWallPendingMs) ? rop3PlayWallPendingMs : 0) + boundaryMs;
          if (typeof rop3PumpWallLastMs === 'number') rop3PumpWallLastMs = wallNow;
          if (typeof rop3PumpPerfLastMs === 'number') {
            const monoNow = typeof rop3MonotonicNow === 'function' ? rop3MonotonicNow() : wallNow;
            rop3PumpPerfLastMs = monoNow;
          }
          const pendBase = typeof rop3RoomWallPendingMs === 'number' && Number.isFinite(rop3RoomWallPendingMs) ? rop3RoomWallPendingMs : null;
          const pendMs = (pendBase ?? (typeof rop3RoomWallFracMs === 'number' ? rop3RoomWallFracMs : 0)) + boundaryMs;
          bankMs = Math.floor(pendMs);
          rop3RoomWallFracMs = pendMs - bankMs;
          rop3RoomWallPendingMs = undefined;

          // Only the ctx pending moves rop3Mini.clockMs (+ pause boundary)
          const ctxPending = (Number.isFinite(rop3Mini.wallPendingMs) ? rop3Mini.wallPendingMs : 0) + boundaryMs;
          const ctxBankMs = Math.floor(ctxPending);
          rop3Mini.wallPendingMs = ctxPending - ctxBankMs;
          rop3Mini.clockMs += ctxBankMs;
        }
        // MiniGame_SetPop @0x7b268 -> TimerPause(1) @0x7b2ac preserves signed now-start without clamping.
        if (bankMs !== 0) rop3Session.minigameBankClock(bankMs);
        try { rop3.session.pauseRoP3Timers(true); } catch { /* SetPop's pause trio: freeze only (RTimerPause @0x7b2a4, TimerPause @0x7b2ac) */ }
      }
      const stepped = { done: s.done };
      if ((s.sfxCount | 0) > before) {
        rop3Mini.sfxSent = true; // MiniGame_SetPop(1|2) -> SM_PlayEff(0,0) (reducer-owned)
        try { rop3Host.audio.handle({ type: 'minigame', phase: 'pop' }); } catch { /* reducer */ }
      }
      publishRoP3MiniState();
      publishRoP3VmState();
      if (stepped.done) void resolveRoP3Minigame(s); // the module's OWN verdict; never an auto-success
    }
    async function resolveRoP3Minigame(s) {
      const slot = rop3Mini?.slot;
      if (slot === undefined || slot === null) return;
      const outcome = s.success ? 'success' : 'failure';
      const d = canvas.dataset;
      d.rop3MiniDone = '1';
      disposeRoP3MiniGame(s);
      rop3Mini = null;
      try {
        // S13-02: MiniGame_ExitMiniGame @0x7d538 arms _mapToLoad(origin) and
        // LoadFrame_setLoadWhat(4) @0x7d5a0, then finalizes without making audio calls.
        // Map_eventSceneInfo @0x722c0 stamps header[4] to scene/request music,
        // LoadFrame_Process @0x6d8cc kind 4 reloads resources, and LoadFrame_Finalize
        // @0x6d7e0 -> EventMgr_onMsgMapLoaded @0x6d894 -> EventMgr_onMsgMapEvent @0x4c41c
        // asserts music after the first entry tick.
        // Invalidate lastMap so the loader frame in rop3GameSlice will run
        // mapHeader -> entry script audio -> bgmReassert via drainRoP3Audio.
        rop3Fx.lastMap = undefined;
        rop3Session.minigameResolve({ id: slot, outcome }); // ExitMiniGame: SUC/FAIL bit + origin re-entry
        // Latch sample, SYNCHRONOUS with the resolve: the slot's SUC/FAIL bit
        // is a transient one-shot router, not a persistent trophy. The origin
        // re-entry script CONSUMES it on its branch — scene 39 f2 runs
        // op96[60,0,0] on the success branch (then the cutscene + op61 walk to
        // scene 27), f1 runs op96[61,0,0] on the failure branch (then op18[8]
        // gameover). By the time the player walks the return tail the bit is
        // natively gone, so the case proof reads THIS sample: the same live
        // array, before any further VM tick.
        const g0 = rop3.session.game;
        const sucBit0 = ROP3_MG_SUC_SWITCH[slot];
        const failRaw0 = ROP3_MG_FAIL_SWITCH[slot];
        const latchedSuc = Number.isInteger(sucBit0) && sucBit0 !== 0xff && getSwitchEventRop3(g0, sucBit0) === 1;
        const latchedFail = Number.isInteger(failRaw0) && failRaw0 !== 0xff && getSwitchEventRop3(g0, failRaw0) === 1;
        d.rop3MiniLatched = latchedSuc ? String(sucBit0) : (latchedFail ? `fail:${failRaw0}` : 'unset');
        d.rop3MiniLatchedSet = (latchedSuc || latchedFail) ? '1' : '0';
        // [P3-C20] ExitMiniGame @0x7d538 only latches the bit (@0x7d570), banks the
        // clocks (@0x7d578/@0x7d580), arms _mapToLoad (@0x7d598/@0x7d59c) and
        // LoadFrame_setLoadWhat(4) (@0x7d5a0) -> GameFrame_changeLoadRes ->
        // Map_loadMap (@0x50d60). The origin re-entry then runs on the ordinary event
        // frames and PARKS on its authored text for the player (slot 7: f2 text 19 /
        // f1 text 13; slot 13: func41 text 62 / func39 text 57).
        // [P3-S21-09 / S13-02 / S13-03] MiniGame_ExitMiniGame @0x7d538 and
        // MiniGame_Render @0x7dd98 do not load, paint or reassert BGM on
        // acknowledgement; room rendering, navigation init and BGM reassert
        // belong to the next LoadFrame_Process @0x6d8cc (@0x6d974-@0x6d978)
        // slice in rop3GameSlice.
        const g = rop3.session.game;
        const sucBit = ROP3_MG_SUC_SWITCH[slot];
        const failRaw = ROP3_MG_FAIL_SWITCH[slot];
        const successSet = Number.isInteger(sucBit) && sucBit !== 0xff && getSwitchEventRop3(g, sucBit) === 1;
        const failSet = Number.isInteger(failRaw) && failRaw !== 0xff && getSwitchEventRop3(g, failRaw) === 1;
        d.rop3MiniOutcome = outcome;
        // rop3MiniSwitch is the state at the resolve instant. The return script
        // has not reached its op96 consumer, so the SUC/FAIL bit normally still
        // reads set.
        d.rop3MiniSwitch = successSet ? String(sucBit) : (failSet ? `fail:${failRaw}` : 'unset');
        d.rop3MiniSwitchSet = (successSet || failSet) ? '1' : '0';
        const snap = rop3.session.snapshot();
        publishRoP3VmState();
        d.rop3Map = String(snap.mapId);
        notify(`검은방 3 — 미니게임 ${outcome} (스위치 ${d.rop3MiniLatched})`);
      } catch (error) {
        d.rop3MiniOutcome = 'error';
        d.rop3MiniError = String(error?.message ?? error);
      }
    }
    function paintRoP3MiniFrame() {
      const d = canvas.dataset;
      if (!rop3Mini) return;
      if (!rop3Mini.art) { d.rop3MiniArt = 'pending'; return; }
      try {
        // [p3-G4] feed the staged t/T_MINI entries (ensureRoP3MiniArt) so the
        // intro/result card is painted with its native DrawPopUp @0x7ada8
        // geometry; only a failed staged-bank read strips the card op.
        // GameFrame_drawTimer(1) (@0x7dff4 tail): the strip reads the live VM
        // clock cell each frame (remaining = limit - elapsed, mode 1).
        const lcd = { CX: canvas.width >> 1, CY: canvas.height >> 1, W: canvas.width, H: canvas.height, dpy: (canvas.height - 310) >> 1 };
        let roomClock = null;
        try { roomClock = describeChapterClock(rop3.session.game, lcd, 'minigame', null, { policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() }); } catch { roomClock = null; }
        const plan = describeRoP3MinigameDraw(rop3Mini.state, { ...rop3Mini.env, roomClock });
        const paintPlan = plan;
        d.rop3MiniText = rop3Mini.art.texts ? 'live' : 'missing:t/T_TOUCH_MINI (linked-text bank unreadable at runtime; surface + input live)';
        validateRoP3MinigameArt(paintPlan, rop3Mini.art);
        const audit = paintRoP3Minigame(renderer.ctx, paintPlan, rop3Mini.art);
        // MainFrame_Render @0x6e654-@0x6e674: active owner first, then MissionData_drawPop.
        // When wait is minigame, composite the retained overlay after minigame repaint
        // without advancing it for extra browser paints.
        if (typeof rop3WaitOverlayPop !== 'undefined' && rop3WaitOverlayPop && rop3WaitOverlayPop.length
            && typeof paintRoP3MissionPop === 'function') {
          paintRoP3MissionPop(renderer.ctx, rop3WaitOverlayPop, {
            cm: (typeof rop3HostArt !== 'undefined' ? rop3HostArt?.banks?.['i/MGR_CM'] : null) ?? null,
            font: (typeof rop3HostArt !== 'undefined' ? rop3HostArt?.font : null) ?? null,
            text: (op) => (op.role === 'title'
              ? (typeof rop3ShellCatalog === 'function' && typeof getMissionTitle !== 'undefined' ? rop3ShellCatalog(getMissionTitle, op.missionId) : '')
              : (typeof rop3ShellText === 'function' ? rop3ShellText(op.bank, op.textId) : '')),
          }, { policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() });
        }
        d.rop3MiniPaint = JSON.stringify(audit).slice(0, 900);
        d.rop3MiniArt = 'painted';
      } catch (error) {
        d.rop3MiniError = String(error?.message ?? error);
      }
    }
    // [audit-J1] Native keypad code for a keyboard event (RoP3 mount parity)
    // Host convention (PC numpad 789/456/123): browser 2 = DOWN, 8 = UP for
    // direction-reading families (Ana, Grasp); number-reading families (Digi, Puzzle)
    // keep the literal digit (native GameFrame_KeyProcess @0x3d784 / contract.js).
    function rop3MiniKeyForEvent(event) {
      const k = event.key;
      if (k === 'Enter') return ROP3_MG_KEY.OK;
      if (k === 'Escape' || k === 'Backspace') return ROP3_MG_KEY.CLR;
      if (k === '*') return ROP3_MG_KEY.STAR;
      if (k === '#') return ROP3_MG_KEY.HASH;
      if (k === 'ArrowUp') return ROP3_MG_KEY.UP;
      if (k === 'ArrowDown') return ROP3_MG_KEY.DOWN;
      if (k === 'ArrowLeft') return ROP3_MG_KEY.LEFT;
      if (k === 'ArrowRight') return ROP3_MG_KEY.RIGHT;
      if (typeof k === 'string' && k.length === 1 && k >= '0' && k <= '9') {
        const fam = rop3Mini?.state?.family;
        if (fam === 'Ana' || fam === 'Grasp') {
          if (k === '2') return 0x38; // browser 2 -> DOWN (native 0x38)
          if (k === '8') return 0x32; // browser 8 -> UP (native 0x32)
        }
        return 0x30 + Number(k);
      }
      return null;
    }

    // ---------------------------- terminal surfaces --------------------------
    function ensureRoP3GameOverMount() {
      if (rop3Host.gameover.status().mounted) return;
      const id = rop3Session.gameoverId();
      if (!Number.isInteger(id)) return;
      rop3.terminalWaits.gameover.arm();
      canvas.dataset.rop3State = 'gameover';
      rop3Host.gameover.mount({ endingId: id });
    }
    function ensureRoP3CreditsMount() {
      if (rop3Host.credits.status().mounted) return;
      rop3.terminalWaits.credits.arm();
      canvas.dataset.rop3State = 'credits';
      if (!rop3Host.credits.mount()) canvas.dataset.rop3Credits = 'unmountable';
    }

    // [p3-G3] select-surface-never-mounted: the op87..90 EventMgr select
    // popup mounts WITH its wait (EventMgr_drawSelect runs inside the
    // EventMgr frame the whole time the wait is parked; isSelectPopup
    // @0x41a30 owns input), and unmounts when the wait leaves. The adapter
    // (src/packs/rop3/ui/select.js) answers taps through the cursor-tap row rule
    // and keys through the VM's own move/confirm verbs.
    let rop3SelectTouchPending = null;
    let rop3DialogueTouchPending = null;
    // EventMgr_Proc 0x49924 consumes one MainFrame_setTouchPoint (0x6e0f4).
    // Skip, popup and close-up share that signed-X slot; dialogue and select
    // keep the slots above. Keyboard OK stays in rop3WaitKeySync.
    let rop3EventTouchPending = null;
    // MainFrame_setTouchPoint @0x6e120 keeps a stored X only while it is > 0.
    // Dialogue, select, skip, popup and close-up share that one EventMgr slot.
    function rop3EventPointHeld() {
      if (rop3EventTouchPending && rop3EventTouchPending.lx > 0) return true;
      if (typeof rop3DialogueTouchPending !== 'undefined' && rop3DialogueTouchPending && rop3DialogueTouchPending.lx > 0) return true;
      if (typeof rop3SelectTouchPending !== 'undefined' && rop3SelectTouchPending && rop3SelectTouchPending.lx > 0) return true;
      return !!(rop3?.dialogueTouchPending && rop3.dialogueTouchPending.lx > 0);
    }
    function queueRoP3EventTouch(lx, ly, kind) {
      if (rop3EventPointHeld()) return false;
      if (typeof rop3DialogueTouchPending !== 'undefined') rop3DialogueTouchPending = null;
      if (typeof rop3SelectTouchPending !== 'undefined') rop3SelectTouchPending = null;
      if (rop3) rop3.dialogueTouchPending = null;
      rop3EventTouchPending = { lx: Math.trunc(lx), ly: Math.trunc(ly), kind };
      return true;
    }
    function consumeRoP3EventTouch() {
      const pending = rop3EventTouchPending;
      // MainFrame_isTouchState @0x6e198 (0x6e1bc..0x6e1c4) returns 1 for signed
      // X >= 0 (including X = 0), while MainFrame_setTouchPoint @0x6e11c..0x6e120
      // rejects replacement only when stored X > 0.
      if (!pending || !(pending.lx >= 0)) {
        rop3EventTouchPending = null;
        return null;
      }
      rop3EventTouchPending = null;
      if (pending.kind === 'skip') {
        try { rop3.session.setSkipEvent(true); } catch { /* seam best-effort */ }
        rop3SkipTaps += 1;
        publishRoP3VmState();
        canvas.dataset.rop3Skip = `skip:0x23:${rop3SkipTaps}`;
        rop3DialoguePaging = { key: null, pageIndex: 0, pageCount: 0, hasMore: false };
        return 'skip:0x23';
      }
      if (pending.kind === 'popup') {
        if (rop3.session.popupAckedThisFrame?.() === true) return 'popup:ack-wait';
        rop3.session.dismissPopup();
        return 'popup';
      }
      if (pending.kind === 'closeUp') {
        rop3.session.releaseCloseUp();
        return 'closeUp';
      }
      return null;
    }
    function syncRoP3SelectMount(snap) {
      const st = rop3Host.select.status();
      const open = !snap.error && snap.wait === 'select';
      if (open && !st.mounted) rop3Host.select.mount();
      else if (!open && st.mounted) {
        rop3Host.select.unmount();
        if (typeof rop3SelectTouchPending !== 'undefined') rop3SelectTouchPending = null;
        if (typeof rop3DialogueTouchPending !== 'undefined') rop3DialogueTouchPending = null;
      }
    }

    // ------------------------------ QuickSave modal --------------------------
    // Native QuickSave_OnMsgOpen(1) @0x530cc (op95 / gameover, never gated) and the
    // manual save SysMenu_select row 1 @0x56774 (the GameMenu sys row;
    // _isNoSave -> the 0x14 refusal at step 4) -> SysMenu_ProcessSave @0x531e8 (steps
    // 3 -> 2 -> 1, the WRITE at step 2, done 0x11/0x13 at the live lcdW) ->
    // QuickSave_KeyPressed @0x53020. The saves adapter owns that step machine
    // (src/packs/rop3/ui/quicksave.js); this host only forwards the request.
    // No browser key opens a manual save: the APK's only QuickSave_OnMsgOpen
    // callers pass r0 = 1 (@0x4452c, @0x450b8); the manual save is the GameMenu
    // sys row alone.
    // SysMenu_select row 1 @0x56774 tests only the _isNoSave byte (no _bInGame test), so a cold-boot
    // Options -> Keyword -> TimeLine -> Options -> System route runs saveType(0) @0x4f144 out of game too.
    const requestRoP3QuickSave = (effect = {}) => rop3Host.saves.requestQuickSave({ ...effect });

    // -------------------------------- audio ----------------------------------
    function sceneMusicByte(mapId) {
      const music = rop3.pack3.scenario?.byScene?.get(mapId)?.header?.music;
      return Number.isInteger(music) && music >= 0 && music <= 255 ? music : 255;
    }
    function drainRoP3Audio() {
      try {
        const mapId = rop3.session.mapId;
        let mapChanged = false;
        // S13-02: Retain the pending map-header / reassert request until the
        // minigame-return loader frame is consumed (LoadFrame_Process @0x6d8cc
        // kind 4 / EventMgr_onMsgMapLoaded @0x6d894 -> EventMgr_onMsgMapEvent
        // @0x4c41c). Only an unconsumed minigame-return request is deferred:
        // the destination entry of a loader that ALSO requests the next map
        // (postDrain's op61 request, EventMgr_tickEvent @0x4bf90) still needs
        // its own Map_eventSceneInfo @0x722f4/@0x722f8 stamp and the
        // EventMgr_onMsgMapEvent @0x4c448-@0x4c44c reassert in the SAME
        // frame, exactly like the APK.
        const pendingMiniReturn = rop3.session?.wait === 'loader'
          && (rop3.session?._rop3Loader == null || rop3.session._rop3Loader.reason === 'minigame-return');
        if (!pendingMiniReturn && mapId !== rop3Fx.lastMap) {
          rop3Fx.lastMap = mapId;
          // Map_eventSceneInfo @0x722c0: stamp SCR[4] into _iSceneBgmIdx/
          // _iBgmIdx WITHOUT touching playback. EventMgr_onMsgMapEvent
          // @0x4c41c runs the initial entry tick (@0x4c430 checkAndDoEvent)
          // and only THEN asserts the resulting request (@0x4c448-@0x4c44c) —
          // the order this drain keeps: stamp -> first-tick audio -> bgmReassert.
          if (Number.isInteger(mapId)) {
            rop3Host.audio.handle({ type: 'mapHeader', music: sceneMusicByte(mapId) });
            mapChanged = true;
          }
        }
        const fx = rop3.session.effects;
        if (Array.isArray(fx)) {
          if (fx.length < rop3Fx.seen) rop3Fx.seen = 0; // a load re-baselined the bank
          for (; rop3Fx.seen < fx.length; rop3Fx.seen += 1) {
            const mapped = rop3.classifyEffect(fx[rop3Fx.seen]);
            if (!mapped) continue;
            if (mapped.host === 'audio') rop3Host.audio.handle(mapped.event);
            else if (mapped.host === 'quicksave') requestRoP3QuickSave(mapped.effect);
            else if (mapped.host === 'profile') {
              try { rop3Host.saves.saveProfile(rop3.session.exportProfile()); } catch (error) {
                canvas.dataset.rop3SaveError = String(error?.message ?? error);
              }
            }
          }
        }
        if (mapChanged) rop3Host.audio.handle({ type: 'bgmReassert' });
      } catch (error) {
        canvas.dataset.rop3AudioDrainError = String(error?.message ?? error);
      }
    }

    // ---------------------------- run starts (native) ------------------------
    /** [P3-S21-10] StartMenu_select @0x8ed88 no-save row 0 runs loadDataType(0)
     *  (@0x8ee1c) and LoadFrame_setLoadWhat(3) (@0x8ee28 -> @0x6d750), which
     *  only initializes the loader state and installs LoadFrame_Process/Render
     *  (@0x6d768/@0x6d770); it never calls GameFrame_loadRes or a Render. The
     *  next timer frame's LoadFrame_Process @0x6d8cc runs lw3 (@0x6d964): frees
     *  the StartMenu, PlaytimeStart @0x6d968, loads the game resources and
     *  Finalize @0x6d944 installs the game/event owner for that frame's
     *  Render. Stage the pack-3 opening so the pump's next frame owns it. */
    function stageRoP3Opening(landing = null) {
      if (typeof rop3 !== 'undefined' && rop3?.session?._hostRunLoaderLeg === true) {
        return landing
          ? applyRoP3RunLanding(landing.decoded, landing.options)
          : beginRoP3Opening();
      }
      let resolve;
      let reject;
      const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
      rop3PendingOpening = { resolve, reject, landing, promise };
      return promise;
    }
    // [P3-S21-10] Continue stages `landing = { decoded, options }` through the
    // same lw3 boundary: ContinueMenu_KeyPressed @0x8f258..@0x8f268 runs
    // loadDataType(1) and tail-calls LoadFrame_setLoadWhat(3) @0x6d750, which
    // only stores _loadWhat and installs LoadFrame_Process/Render
    // (@0x6d764-@0x6d770). LoadFrame_Process @0x6d8cc handles lw3 on the next
    // timer frame (@0x6d964: free, GameFrame_PlaytimeStart @0x6d968, load
    // resources) and Finalize @0x6d7e0 installs the owner for that frame's
    // Render, so enterScene and the first paint belong there.
    async function beginRoP3Opening() {
      // [P3-C20] LoadFrame lw3 -> Map_loadMap(0): the opening plays on the ordinary
      // event frames and parks on every tap box, on the tutorial choice (op90,
      // untimed, no cursor) and on each notice until the PLAYER answers it. The boot
      // hold stops on the first player-owned wait; from there the rAF pump owns the
      // frames and the tap/key legs own every answer. There is no drain epoch.
      const held = await rop3.drainOpening({ holdDialogue: true });
      publishRoP3RoomStats(held.room);
      const d = canvas.dataset;
      d.game = '3';
      d.rop3Map = String(held.mapId);
      d.rop3VmMap = String(held.mapId);
      if (held.dialogue) {
        d.rop3DialogueState = 'held';
        d.rop3DialogueText = String(held.dialogue.rawText ?? '');
        // [rop3-host-r4]
        let heldName = null;
        if (Number.isInteger(held.dialogue.charId)) { try { heldName = rop3ShellCatalog(getCharName, held.dialogue.charId); } catch { heldName = null; } }
        const heldView = rop3.paintDialogue(held.dialogue.rawText, {
          mode: held.dialogue.mode ?? 0,
          opcode: held.dialogue.opcode ?? null,
          battleFace: held.dialogue.battleFace === true,
          frameNo: rop3DialogueBlinkFrame,
          name: heldName,
        });
        rop3DialogueBlinkFrame = (rop3DialogueBlinkFrame + 1) % 10;
        d.rop3DialogueOrigin = heldView?.origin ? `${heldView.origin.x},${heldView.origin.y}` : 'none';
        d.rop3DialogueBackdrop = heldView?.backdrop ? `${heldView.backdrop.x},${heldView.backdrop.y},${heldView.backdrop.w},${heldView.backdrop.h}` : 'none';
        d.rop3DialogueMarker = heldView?.marker ? (heldView.marker.visible ? `on:${heldView.marker.cells}` : 'off') : 'none';
        d.rop3DialoguePitch = String(heldView?.lineHeight ?? '');
      }
      if (held.terminal === 'gameover') ensureRoP3GameOverMount();
      else if (held.terminal === 'credits') ensureRoP3CreditsMount();
      rop3Fx.lastMap = held.mapId;
      rop3ResetWorldNav(); // first playable room: Cursor_initValue + Map_initVar
      publishRoP3VmState();
      return held;
    }

    async function applyRoP3RunLanding(decoded, options = {}) {
      const d = canvas.dataset;
      const mapId = Number.isInteger(decoded?.run?.mapId) ? decoded.run.mapId : null;
      if (mapId === null) {
        d.rop3SaveError = 'rop3 host: installed run save carries no mapId';
        return;
      }
      try {
        importRoP3RunRecord(decoded, { full: options.full !== false });
        rop3.enterScene(mapId); // loader-facade map handoff, inventory preserved
        if (typeof rop3.consumeLoaderRenderStep === 'function') {
          rop3.consumeLoaderRenderStep();
        } else if (rop3.session?.wait === 'delay' && rop3.session.delayTicks > 0) {
          rop3.session.delayTicks -= 1;
          if (rop3.session.delayTicks <= 0) {
            rop3.session.delayTicks = 0;
            rop3.session.wait = null;
          }
        }
        // [P3-C20] lw3 GameFrame_loadRes -> Map_loadMap (@0x50e70) is the same map
        // load a door or a minigame exit performs (lw4 @0x50d60): the entry chunk runs
        // on the event frames and parks on its own waits for the player. No drain.
        // S16-02: the landed scene header must be stamped BEFORE that entry tick,
        // and EventMgr_onMsgMapEvent's final request (0x4c448) asserted after it —
        // exactly the stamp -> tick-audio -> reassert order of drainRoP3Audio.
        rop3Fx.lastMap = undefined;
        drainRoP3Audio();
        await rop3RenderRoomWithBand();
        rop3Fx.lastMap = rop3.session.mapId;
        rop3ResetWorldNav(); // continue landing: Cursor_initValue + Map_initVar
        // [P3-C20] The entry tail (op3 camera moves, op61 walks) runs on the event
        // frames AFTER its player waits: re-anchor the world nav at the first true
        // room idle so the published cursor/camera matches the live VM (the native
        // tap hit-test uses the post-entry camera). No drain.
        rop3Fx.landingAnchor = true;
        const snap = rop3.session.snapshot();
        d.rop3RunRestored = JSON.stringify({ mapId: snap.mapId, inventory: [...(snap.inventory ?? [])] });
        publishRoP3VmState();
        notify(`검은방 3 — 저장된 장면 ${String(snap.mapId)}에서 이어합니다`);
      } catch (error) {
        d.rop3SaveError = String(error?.message ?? error);
        notify(`검은방 3 — 이어하기 실패: ${String(error?.message ?? error)}`);
      }
    }

    // [rop3-parity-lifecycle] LoadFrame lw5 -> MAIN MENU: the op28 script
    // tail (EventMgr_tickEvent @0x4bfb8) and QuitGame 예 (@0x5942c
    // SM_ReleaseBgSnd + @0x59438 setLoadWhat(5)). GameFrame_ReleaseRes drops
    // the run; the next start re-inits it (resetRoP3Run / loadDataType).
    function rop3StageQuitToMainMenu() {
      const d = canvas.dataset;
      try { if (rop3Host?.saves?.quickSavePopup) rop3Host.saves.dismiss(); } catch { /* dismiss quicksave */ }
      try { rop3Host?.audio?.handle({ type: 'opcode', opcode: 28 }); } catch { /* SM_ReleaseBgSnd */ }
      rop3Shell.menu = null;
      rop3Shell.leaf = null;
      rop3GameStarted = false;
      rop3PendingLoadWhat5 = true;
      if (rop3Host) rop3Host.pendingLoadWhat5 = true;
      d.rop3MenuLoadWhat = '5';
      d.rop3MainMenuVia = 'lw5:quit';
      d.rop3Menu = 'closed';
      d.rop3Leaf = 'closed';
      d.rop3MenuKey = 'sys:quit:yes';
      d.rop3SysSubLeaf = 'none';
      d.rop3QuitGameAction = 'quit:yes';
    }
    let rop3LeaveFxSeen = 0;
    function rop3ReturnToMainMenu(via) {
      const d = canvas.dataset;
      rop3PendingLoadWhat5 = false;
      if (rop3Host) rop3Host.pendingLoadWhat5 = false;
      rop3Shell.menu = null;
      rop3Shell.leaf = null;
      rop3Shell.titleLeaf = null;
      rop3Shell.front = null;
      try { rop3Host.gameover.unmount(); } catch { /* adapter best-effort */ }
      try { if (rop3Host.credits.status().mounted) rop3Host.credits.unmount(); } catch { /* adapter best-effort */ }
      try { if (rop3Host.select.status().mounted) { rop3Host.select.unmount(); if (typeof rop3SelectTouchPending !== 'undefined') rop3SelectTouchPending = null; } } catch { /* adapter best-effort */ }
      if (typeof rop3DialogueTouchPending !== 'undefined') rop3DialogueTouchPending = null;
      if (rop3Mini) { try { disposeRoP3MiniGame(rop3Mini.state); } catch { /* best-effort */ } rop3Mini = null; }
      // LoadFrame lw5 -> MainMenu_initVal @0x6f730 clears only _bInGame; the
      // loader5 release path (0x6d914-0x6d944) never calls PlaytimePause.
      // ORIGINAL-BUG P3-S15-R2-02: the APK leaves the +0x68 play latch exactly
      // as the ending left it, so a resumed clock keeps running through the
      // title (TimeLine_OnMsgOpen @0x54fb4 later banks that time).
      if (typeof rop3PatchEnabled === 'function' && rop3PatchEnabled('ROP3-B17', 'rop3ReturnToMainMenu:pausePlaytime')
        && typeof playtimePauseRoP3 === 'function' && rop3PlayClock && rop3?.session?.game) {
        playtimePauseRoP3(rop3PlayClock, rop3.session.game, 1);
      }
      rop3GameStarted = false;
      rop3Fx.lastMap = undefined;
      d.rop3MenuLoadWhat = '5';
      d.rop3MainMenuVia = String(via);
      d.rop3State = 'title';
      d.rop3VmState = 'title';
      // SM_ReleaseBgSnd (op28 @0x4b12c already released it; QuitGame @0x5942c does it here).
      try { rop3Host.audio.handle({ type: 'opcode', opcode: 28 }); } catch { /* reducer */ }
      rop3Host.title.openMainMenu({ full: true }); // MainMenu_OnMsgOpen(1) (titleOnPhase('menu') replays the menu BGM)
      notify('검은방 3 — 메인메뉴로 돌아갑니다.');
    }
    /** Walk new VM effects for the lw5 hand-off. Native EventMgr_tickEvent
     *  @0x4bfa8-@0x4bfb8 reads the leave byte [em+0x502] and calls
     *  LoadFrame_setLoadWhat(5) unconditionally at the script end: it tests
     *  neither saveStep nor quickState, so a completed collection notice never
     *  holds the return.
     *  S17-05: The requesting frame stages the lw5 request and completes its
     *  frame, preserving its framebuffer and input ownership; the next
     *  Process phase (LoadFrame_Process @0x6d8cc) runs the cleanup, opens
     *  MainMenu @0x6d858, and starts its BGM @0x6d864. */
    function rop3ConsumeMainMenuHandoff() {
      if (!rop3GameStarted) return false;
      const pending = typeof rop3PendingMainMenuHandoff !== 'undefined' ? rop3PendingMainMenuHandoff : null;
      if (pending) {
        if (typeof rop3PendingMainMenuHandoff !== 'undefined') rop3PendingMainMenuHandoff = null;
        try { if (rop3Host.saves?.quickSavePopup) rop3Host.saves.dismiss(); } catch { /* frame teardown */ }
        if (pending === 'lw5:op28') rop3ReturnToMainMenu('lw5:op28');
        else rop3ReturnToMainMenu(pending);
        // MainFrame_Render @0x6e654: the newly installed MainMenu owner
        // Render (@0x6e66c) completes before the MissionData_drawPop tail
        // (@0x6e674) in this same completed frame. The title tick owns the
        // async owner paint; the one drawPop tail follows it.
        let rop3HandoffOwnerPaint = null;
        try { rop3HandoffOwnerPaint = rop3Host.title?.tick?.(50); } catch { rop3HandoffOwnerPaint = null; }
        const rop3HandoffDrawPopTail = () => {
          if (typeof rop3MissionPopSlice === 'function') rop3MissionPopSlice();
        };
        if (rop3HandoffOwnerPaint && typeof rop3HandoffOwnerPaint.then === 'function') {
          const tail = Promise.resolve(rop3HandoffOwnerPaint).then(rop3HandoffDrawPopTail, rop3HandoffDrawPopTail);
          if (typeof rop3ActivePaintTail !== 'undefined') rop3ActivePaintTail = tail;
          else void tail;
        } else rop3HandoffDrawPopTail();
        return true;
      }
      const fx = rop3.session.effects;
      if (!Array.isArray(fx)) return false;
      if (fx.length < rop3LeaveFxSeen) rop3LeaveFxSeen = 0;
      for (; rop3LeaveFxSeen < fx.length; rop3LeaveFxSeen += 1) {
        const e = fx[rop3LeaveFxSeen];
        if (e?.type === 'sceneResources' && e.loadWhat === 5) {
          rop3LeaveFxSeen += 1;
          // EventMgr_tickEvent @0x4bfb4 installs LoadFrame_setLoadWhat(5).
          // Staged for the next Process phase (LoadFrame_Process @0x6d8cc).
          if (typeof rop3PendingMainMenuHandoff !== 'undefined') rop3PendingMainMenuHandoff = 'lw5:op28';
          // MainFrame_Render @0x6e654 tail MissionData_drawPop @0x6e674 on
          // the lw5 requesting frame (the EventMgr owner Render just returned).
          if (typeof rop3MissionPopSlice === 'function') rop3MissionPopSlice();
          return true;
        }
      }
      return false;
    }

    async function startRoP3Run(mode) {
      // [S19-05] the deferred leg: rop3GameSlice sets `_hostRunLoaderLeg` for the callback that owns LoadFrame_Process
      const deferred = rop3.session?._hostRunLoaderLeg === true;
      if (rop3GameStarted || (rop3StartInFlight && !deferred)) return;
      rop3StartInFlight = true;
      // [P3-S21-07] Baseline the element-entry counter BEFORE the loader runs:
      // the load's own GameFrame entry (only when it had no entry event) must
      // still apply the default rate; an opening event must leave the 50 ms
      // menu timer in place until it completes.
      if (rop3.session) rop3.session._hostElementEnterSeen = rop3.session.elementEnterSeq?.() ?? 0;
      if ((mode === 'new' || mode === 'gameinit' || mode === 'restart') && !deferred && typeof rop3Host?.title?.unmount === 'function') {
        // [S19-05] StartMenu_select fresh @0x8ee1c-@0x8ee28, InitComp_KeyPressed @0x8e340-@0x8e348
        // and RestartSaved_KeyPressed @0x8e378-@0x8e380 each do LoadFrame_setLoadWhat(3) only
        // (@0x6d764 store, @0x6d768 Initialize, @0x6d770 SetElementFunc: null keys + LoadFrame_Process).
        // loadDataType is synchronous: the fresh branch writes it here; gameinit/restart already wrote
        // it at the 예 answer (prepare). LoadFrame_Process @0x6d8cc (PlaytimeStart @0x6d968,
        // GameFrame_loadRes @0x6d96c, Finalize -> onMsgMapLoaded @0x6d894) runs on the NEXT timer
        // callback, which consumes `_hostPendingRunStart`.
        try {
          if (mode === 'new' || rop3RunDriver.prepared() !== mode) rop3RunDriver.prepare(mode);
          rop3Host.title.unmount(); // null keys: the title no longer takes input or ticks
          rop3.session._hostPendingRunStart = mode;
        } catch (error) {
          canvas.dataset.rop3HostError = String(error?.message ?? error);
          notify(`검은방 3 — 시작 실패: ${String(error?.message ?? error)}`);
          try { rop3Host.title.mount(); } catch { /* title may already be mounted */ }
          rop3StartInFlight = false;
        }
        return;
      }
      const isFreshLoad = mode === 'new' || mode === 'gameinit' || mode === 'restart'
        || (mode === 'continue' && !(typeof rop3Host.saves?.hasRunSave === 'function' && rop3Host.saves.hasRunSave()));
      if (isFreshLoad) {
        // Native LoadFrame_Process @0x6d968: GameFrame_PlaytimeStart runs BEFORE loadRes @0x6d96c.
        // Stamp playtime clock at entry for fresh game / loadWhat=3 modes.
        playtimeStartRoP3(rop3PlayClock); // LoadFrame lw3 @0x6d968 GameFrame_PlaytimeStart
        if (typeof rop3LoadingRes !== 'undefined') rop3LoadingRes = true;
        if (typeof rop3LoadAccruedMs === 'number') rop3LoadAccruedMs = 0;
      }
      // MC_knlCurrentTime, the same sample the pump folds. Extracted hosts
      // that do not bind the wall clock keep the page performance clock.
      const sampleLoadWall = () => {
        try {
          if (typeof rop3WallNow === 'function') return rop3WallNow();
        } catch { /* page clock below */ }
        return (typeof performance !== 'undefined' && typeof performance.now === 'function') ? performance.now() : Date.now();
      };
      const loadStartWall = sampleLoadWall();
      if (isFreshLoad) {
        // [S07-R2-05] Exclude the pre-start pending interval preceding PlaytimeStart
        // @0x4fd30 while preserving room/minigame clocks, so the time before the run
        // is never charged to playtime.
        if (typeof rop3PlayWallPendingMs === 'number') rop3PlayWallPendingMs = 0;
        const preStartWall = (typeof rop3PumpWallLastMs === 'number' && rop3PumpWallLastMs > 0)
          ? Math.max(loadStartWall - rop3PumpWallLastMs, 0)
          : 0;
        if (preStartWall > 0 && typeof rop3PlayWallCreditMs === 'number') {
          rop3PlayWallCreditMs += preStartWall;
        }
      }
      try {
        const result = await rop3RunDriver.start(mode);
        // [P3-S21-10] Continue's LoadFrame lw3 handoff is staged by
        // installRunSave on the same transaction; the next timer frame runs
        // LoadFrame_Process (map load + first Render) before PlaytimeStart and
        // the run hand-off continue here.
        if (typeof rop3PendingOpening !== 'undefined' && rop3PendingOpening?.promise) {
          await rop3PendingOpening.promise;
        }
        if (isFreshLoad) {
          if (rop3PlayClock.paused === 0) {
            const wallDelta = Math.floor(sampleLoadWall() - loadStartWall);
            const accrued = typeof rop3LoadAccruedMs === 'number' ? rop3LoadAccruedMs : 0;
            // PlaytimePause folds now-stamp once (@0x4fcc4). Slice deliveries
            // already took their share. The remainder is still inside the
            // pump's unconsumed wall pending, so credit it and let the next
            // fold drop it instead of counting the load twice.
            if (wallDelta > accrued) {
              const extra = wallDelta - accrued;
              playtimeAdvanceRoP3(rop3PlayClock, extra, (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))());
              if (typeof rop3PlayWallCreditMs === 'number') rop3PlayWallCreditMs += extra;
            }
          }
        } else {
          playtimeStartRoP3(rop3PlayClock); // LoadFrame lw3 @0x6d968 GameFrame_PlaytimeStart
        }
        if ((mode === 'continue' || mode === 'restart') && !result?.decoded && !result?.opened) {
          rop3Host.title.mount();
          notify('검은방 3 — 불러올 저장 데이터가 없습니다 (새 게임을 진행하세요).');
          return;
        }
        rop3Shell.leaf = null;
        rop3Shell.menu = null;
        delete canvas.dataset.rop3Leaf;
        delete canvas.dataset.rop3Menu;
        rop3GameStarted = true;
        rop3PendingLoadWhat5 = false;
        if (rop3Host) rop3Host.pendingLoadWhat5 = false;
        // No unconditional SetElementFunc here: LoadFrame lw3 @0x6d968 runs
        // GameFrame_loadRes -> Map_loadMap, and EventMgr_onMsgMapLoaded calls
        // SetElementFunc @0x4c480 ONLY when no entry event owns the frame.
        rop3SyncElementFrameRate();
      } catch (error) {
        canvas.dataset.rop3HostError = String(error?.message ?? error);
        notify(`검은방 3 — 시작 실패: ${String(error?.message ?? error)}`);
        try { rop3Host.title.mount(); } catch { /* title may already be mounted */ }
      } finally {
        if (typeof rop3LoadingRes !== 'undefined') rop3LoadingRes = false;
        rop3StartInFlight = false;
      }
    }

    // ------------------------------ ONE rAF pump -----------------------------
    // [p3-G3] pump-auto-dismisses-dialogue-select-popup: the ORIGINAL parks
    // the interpreter at every text/select/popup wait and waits INDEFINITELY
    // for player input (EventMgr_KeyPressed @0x4964c: every arm is key-gated
    // — OK @0x496a0/@0x49844->keyPressedInTextBox @0x48c0c, the select row
    // pair @0x496b0-@0x496c4, -16 @0x49804, skip @0x49740;
    // EventMgr_checkTouchPoint @0x49878 injects -5 on a tap; nothing on the
    // native side ever auto-answers a wait outside _bSkipEvent fast-forward).
    // The pump therefore NO LONGER dismisses dialogue/select/popup waits:
    // they end on the tap route / keydown legs only.
    // [P3-C20] No pump epoch answers a wait, the new-game opening included.
    let rop3PumpLastTs = 0;
    let rop3PumpRaf = 0;
    // MainFrame_Render @0x6e654 runs once per scheduled timer frame; extra
    // rAF callbacks preserve the completed pixels. The pump publishes its
    // due flag here so rop3PaintFrame can tell a scheduled repaint (owner
    // base) from an extra one (keep the frame, no lone toast composite).
    let rop3PaintFrameDue = true;
    // [P3-S21-12] The native ONE-SHOT kernel deadline (MIDASKernelManager::
    // timerLoop @0x9a7c0) lives on the session as `_hostPumpDeadline` (0 =
    // [P3-S21-12] The native ONE-SHOT kernel deadline (MIDASKernelManager::
    // timerLoop @0x9a7c0) lives on the session as `_hostPumpDeadline` (0 =
    // not armed) so the extracted pump carries no extra free binding.
    // [P3-S21-08] `_hostFrameSeq` separately identifies the scheduled frame:
    // every repaint keeps that id even when the callback re-arms its deadline.
    // [S18-07] MC_knlCurrentTime @0x9a78c is ftime's signed SECONDS*1000 +
    // integer milliseconds (the shipped bridge resolves it to CLOCK_REALTIME);
    // it is not rAF/performance.now. Pack 3 samples this integer wall clock at
    // the native points (frame slices, input latches, pause boundaries) so a
    // system time correction moves the countdowns exactly as the APK's do.
    // ORIGINAL-BUG P3-S18-07: the original's elapsed-time arithmetic follows
    // the non-monotonic wall clock, so a clock correction jumps countdowns.
    function rop3WallNow() { return Math.trunc(Date.now()); }
    // Monotonic companion used ONLY to measure the between-rAF tail at a pause
    // boundary (S18-06). The native pause reads the wall clock; the interval
    // since the last pump is the same in either domain, and rAF timestamps
    // share performance.now's origin.
    function rop3MonotonicNow() {
      try {
        if (typeof globalThis !== 'undefined' && typeof globalThis.performance?.now === 'function') return globalThis.performance.now();
      } catch { /* monotonic clock unavailable */ }
      return Date.now();
    }
    let rop3PumpWallLastMs = 0; // MC_knlCurrentTime of the last pump/pause sample
    let rop3PumpPerfLastMs = 0; // rAF/performance sample of the last pump
    let rop3HiddenWallMs = 0; // wall ms when the app was hidden (minigame/particle gap)
    // [rop3-parity-title-menu] MyTimer frame period. onStartApp @0x84efc /
    // MainFrame_ShowNotify @0x6e5c4 -> MyTimer_setTimer -> setFrameRateMenu
    // @0x7e934 (20 fps = 50 ms); GameFrame_SetElementFunc @0x503b8 ->
    // MyTimer_setFrameRateDefault @0x7e914 -> period = 1000 / default fps
    // (MyTimer_setFrameRate @0x7e8d4 64-bit divide), the default fps being
    // _iOptionSpeed[_iOptionSel[6]] stored by MyTimer_changeDefaultFps
    // @0x7e8f4 (OptMainMenu_setValue case 6 @0x53d00) — it only takes effect
    // at the NEXT SetElementFunc. Nothing else lowers it back to 50 ms.
    let rop3FramePeriodMs = 50;
    function rop3SetElementFrameRate() {
      const fps = ROP3_OPTION_SPEED[rop3OptionCells()[6]] ?? 19;
      rop3FramePeriodMs = Math.trunc(1000 / fps);
      canvas.dataset.rop3FramePeriod = String(rop3FramePeriodMs);
    }
    /** [P3-S21-07] GameFrame_SetElementFunc @0x503b8 is the ONE caller of
     *  MyTimer_setFrameRateDefault @0x7e914: the live period keeps the 20 fps
     *  menu timer (@0x7e934) through every loader/title/opening event and only
     *  the element-entry notifications switch it to the configured default.
     *  The VM publishes those entries (event completion @0x4bf60/@0x4bfc8/
     *  @0x4bfd0 and the event-free map load @0x4c480). */
    function rop3SyncElementFrameRate() {
      if (!rop3GameStarted) return;
      const seq = rop3.session?.elementEnterSeq?.() ?? 0;
      if (seq === (rop3.session?._hostElementEnterSeen | 0)) return;
      rop3.session._hostElementEnterSeen = seq;
      rop3SetElementFrameRate();
    }
    let rop3SliceBusy = false;
    let rop3AppHidden = false; // [p3-G3] no-hide-show-lifecycle-pack3: the pack-3 lifecycle owner (GameFrame_HideNotify @0x50180 shape)
    // [rop3-parity-lifecycle] The hide/show callbacks are per ELEMENT
    // (MainFrame_ElementAt @0x6dcb8): while EventMgr owns the frame,
    // EventMgr_OnMsgEvent @0x41f80-@0x41fac installs MainFrame_GameHideNotifySM
    // @0x6e568 / GameShowNotifySM @0x6e534, which only stop/replay the sound and
    // never pause a clock. The pausing EventMgr_HideNotify @0x42958 exists but
    // is not installed by the event owner. GameFrame_HideNotify @0x50180 does
    // run the pause trio for the room element.
    let rop3HiddenEventOwner = false; // the element that was current at hide time
    let rop3HiddenLoadPlayPaused = false;
    let rop3HiddenEventPlayPaused = false;
    let rop3HiddenSelectPaused = false;
    function rop3HideEventOwnsFrame() {
      const mini = typeof rop3Mini !== 'undefined' ? rop3Mini : null;
      if (mini) return true;
      const leaf = typeof rop3Shell !== 'undefined' ? rop3Shell.leaf : null;
      if (leaf && (leaf.kind === 'item' || leaf.kind === 'minimap')) return true;
      const sess = typeof rop3 !== 'undefined' ? rop3.session : null;
      if (sess && (sess.wait !== null || (sess.funcQueue && sess.funcQueue.length > 0))) return true;
      return false;
    }
    function pauseHideLoadPlayClock() {
      const loading = typeof rop3LoadingRes !== 'undefined' ? rop3LoadingRes : false;
      const mini = typeof rop3Mini !== 'undefined' ? rop3Mini : null;
      if (!(loading || (mini && mini.loading))) return;
      if (rop3PlayClock.paused !== 0) return;
      if (!applyRoP3Patch((() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))(), 'ROP3-B23', 'index:hideLoadFramePlaytime', {})) return;
      playtimePauseRoP3(rop3PlayClock, rop3.session.game, 1);
      rop3HiddenLoadPlayPaused = true;
    }
    function pauseHideEventClocks() {
      if (typeof rop3GameStarted !== 'boolean' || !rop3GameStarted) return;
      if (!rop3HideEventOwnsFrame()) return;
      if (rop3PlayClock.paused !== 0) return;
      if (!applyRoP3Patch((() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))(), 'ROP3-B23', 'index:hidePauseEventAndMenuClocks', {})) return;
      playtimePauseRoP3(rop3PlayClock, rop3.session.game, 1);
      rop3HiddenEventPlayPaused = true;
      if (rop3.session.wait === 'select') {
        try { rop3.session.pauseSelectTimer?.(true); } catch { /* expected: select timer seam optional */ }
        rop3HiddenSelectPaused = true;
      }
    }
    function pauseHideMiniTimer() {
      const mini = typeof rop3Mini !== 'undefined' ? rop3Mini : null;
      if (!mini || mini.loading) return;
      if (!mini.state || mini.state.popup !== 'play') return;
      if (!applyRoP3Patch((() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))(), 'ROP3-B23', 'index:hidePauseMinigameTimer', {})) return;
      mini.state = miniPauseTimer(mini.state, true, mini.clockMs);
      mini.hiddenPausedTimer = true;
    }
    function handleRoP3AppHideClocks() {
      pauseHideLoadPlayClock();
      pauseHideEventClocks();
      pauseHideMiniTimer();
    }
    function resumeShowMiniTimer(hiddenGap) {
      const mini = typeof rop3Mini !== 'undefined' ? rop3Mini : null;
      if (!mini || !mini.hiddenPausedTimer) return;
      if (Number.isFinite(hiddenGap) && hiddenGap > 0) {
        const pen = Number.isFinite(mini.wallPendingMs) ? mini.wallPendingMs : 0;
        mini.wallPendingMs = Math.max(0, pen - hiddenGap);
      }
      mini.state = miniPauseTimer(mini.state, false, mini.clockMs);
      mini.hiddenPausedTimer = false;
    }
    function resumeShowPlayClocks(hiddenGap) {
      if (rop3HiddenLoadPlayPaused || rop3HiddenEventPlayPaused) {
        if (Number.isFinite(hiddenGap) && hiddenGap > 0) {
          const pen = typeof rop3PlayWallPendingMs === 'number' ? rop3PlayWallPendingMs : 0;
          rop3PlayWallPendingMs = Math.max(0, pen - hiddenGap);
        }
      }
      if (rop3HiddenLoadPlayPaused) {
        playtimePauseRoP3(rop3PlayClock, rop3.session.game, 0);
        rop3HiddenLoadPlayPaused = false;
      }
      if (rop3HiddenEventPlayPaused) {
        playtimePauseRoP3(rop3PlayClock, rop3.session.game, 0);
        rop3HiddenEventPlayPaused = false;
      }
      if (rop3HiddenSelectPaused) {
        try { rop3.session.resumeSelectTimer?.(); } catch { /* expected: select timer seam optional */ }
        rop3HiddenSelectPaused = false;
      }
    }
    function resumeShowRoomTimersIfAllowed(sess) {
      const mini = typeof rop3Mini !== 'undefined' ? rop3Mini : null;
      if (mini && mini.state && mini.state.popup !== 'play'
        && applyRoP3Patch((() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))(), 'ROP3-B23', 'index:showKeepMiniPopupPaused', { popup: mini.state.popup })) {
        return;
      }
      try { sess?.pauseRoP3Timers(false); } catch { /* expected: session pause seam optional */ }
    }
    function handleRoP3AppShowClocks(hiddenGap) {
      resumeShowMiniTimer(hiddenGap);
      resumeShowPlayClocks(hiddenGap);
    }
    function clearRop3NotebookHold() {
      if (!applyRoP3Patch((() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))(), 'ROP3-B28', 'index:clearNotebookHold', {})) return;
      rop3NbHold = null;
    }
    function restoreCloseFrontBgm() {
      if (!applyRoP3Patch((() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))(), 'ROP3-B25', 'index:closeFrontOptMainBgm', {})) return;
      try { rop3Host.audio.handle({ type: 'title', phase: 'enter' }); } catch { /* expected: audio adapter optional */ }
    }
    function clearNbPendingOnRelease() {
      const shell = typeof rop3Shell !== 'undefined' ? rop3Shell : null;
      const nb = shell && shell.leaf ? shell.leaf.nb : null;
      if (!nb || (nb.view !== 'keyword' && nb.view !== 'timeline')) return;
      const pending = typeof rop3ShellPendingTap !== 'undefined' ? rop3ShellPendingTap : null;
      if (pending && applyRoP3Patch((() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))(), 'ROP3-B28', 'index:preservePendingTapOnKeyRelease', {})) return;
      rop3ShellPendingTap = null;
    }
    function clearCollPendingOnRelease() {
      const shell = typeof rop3Shell !== 'undefined' ? rop3Shell : null;
      const cs = shell ? shell.collection : null;
      if (!cs || cs.view !== 'KeywordMenu') return;
      const pending = typeof rop3CollTapPending !== 'undefined' ? rop3CollTapPending : null;
      if (pending && applyRoP3Patch((() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))(), 'ROP3-B28', 'index:preservePendingTapOnKeyRelease', {})) return;
      rop3CollTapPending = null;
    }
    function applyTimelineKey(nb, leaf, key, paperMoving) {
      const out = nbTimeLineKey(nb.tl, key, { paperMoving, defer: true, policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() });
      if (out === 'move' || out === 'tab' || out === 'close') return out;
      if (paperMoving) return 'swallow';
      rop3NbHold = { key, t0: typeof rop3WallNow === 'function' ? rop3WallNow() : performance.now(), view: 'timeline', tlDeferred: out };
      return 'queued';
    }
    function releaseTimelineDeferredHold(nb, leaf, hold) {
      const def = hold && (hold.tlDeferred || hold.deferred);
      if (!def) return null;
      const r = nbTimeLineRelease(nb.tl, { ...hold, deferred: def }, { policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() });
      if (!r) return null;
      if (r.action === 'close') return rop3CloseLeaf('key:' + hold.key);
      if (r.action === 'tab') return rop3LeafLeftRight(hold.key === 0x31);
      return 'move';
    }
    let rop3SelectFrameNo = 0; // [p3-G3] MainFrame 50 ms-slice twin for the select clock blink (@0x420d0 frameNo%10<=4)
    /** [P3-S21-V02] MainFrame_Get(): the one global word MainFrame_Process
     *  @0x6e4d8 owns (EventMgr_drawDnArrow @0x42214 reads it). */
    function rop3MainFrameWord() {
      const n = rop3.session?._mainFrameCount;
      return Number.isInteger(n) ? n : 0;
    }
    // [rop3-parity-lifecycle] _lPlayTime clock (GameFrame +0x60/+0x68):
    // PlaytimeStart at LoadFrame lw3 (@0x6d968); GameFrame_Process /
    // EventMgr_Render run it (PlaytimePause(0) @0x51f34/@0x4c25c); GameMenu
    // (@0x5919c), MissionMenu (@0x87acc), TimeLine (@0x54fb8) and QuickSave
    // (@0x53138) fold+pause it (PlaytimePause(1)). MiniMap/QuickMenu never
    // touch it (timers only), and minigames keep it running.
    const rop3PlayClock = createRoP3PlayClock();
    // [rop3-parity-lifecycle] MissionData queue (MainFrame_Initialize @0x6e6f4
    // MissionData_Init; MainFrame_Render @0x6e674 MissionData_drawPop every
    // frame over every frame owner): GameData_setMissionSwitch pushes land in
    // game.missionPushLog and are moved here in call order.
    const rop3MissionPop = createRoP3MissionPop();
    // MainFrame_Render @0x6e654 draws the active element FIRST and then
    // unconditionally tail-calls MissionData_drawPop @0x6e674. The async
    // element painters (bag/menu/notebook/collection) must therefore finish
    // before the toast composite; this tail is the last one started.
    let rop3ActivePaintTail = Promise.resolve();
    function rop3TrackActivePaint(promise) {
      rop3ActivePaintTail = Promise.resolve(promise).catch(() => {});
      return rop3ActivePaintTail;
    }
    function rop3MissionPopDrain() {
      const log = rop3.session.game?.missionPushLog;
      if (Array.isArray(log) && log.length > 0) {
        for (const id of log.splice(0)) pushRoP3MissionPop(rop3MissionPop, id);
      }
    }
    // MainFrame_Render @0x6e654 draws the element, THEN MissionData_drawPop
    // @0x349e0, every frame. The pop is translucent (mode-3 strips), so it is
    // painted only over a FULL room repaint (never stacked on a stale frame),
    // and one more repaint clears it when it ends. Room-idle frames only: a
    // repaint under a dialogue/select wait would erase that surface.
    let rop3WaitFrameRepainted = false;
    let rop3WaitOverlayPop = null; // latest MissionData_drawBase ops while a wait owns the frame
    let rop3WaitOverlayLaid = false;
    function rop3PaintMissionPopupOverlay() {
      if (rop3WaitOverlayPop && rop3WaitOverlayPop.length) {
        try {
          const audit = paintRoP3MissionPop(renderer.ctx, rop3WaitOverlayPop, {
            cm: rop3HostArt?.banks?.['i/MGR_CM'] ?? null,
            font: rop3HostArt?.font ?? null,
            text: (op) => (op.role === 'title' ? rop3ShellCatalog(getMissionTitle, op.missionId) : rop3ShellText(op.bank, op.textId)),
          }, { policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() });
          if (audit) canvas.dataset.rop3MissionPopPaint = JSON.stringify(audit);
        } catch (error) { canvas.dataset.rop3HostError = String(error?.message ?? error); }
      }
    }
    /** MainFrame_Render @0x6e654 tail (MissionData_drawPop) and QuickSave_Render
     *  @0x53398 (EventMgr_Render arm, state 1): over a dialogue/select frame the
     *  overlays are painted right after that slice's EventMgr repaint. */
    function rop3PaintWaitOverlays() {
      if (!rop3WaitFrameRepainted) return;
      rop3WaitFrameRepainted = false;
      try {
        const popup = rop3Host.saves.quickSavePopup;
        if (popup && !rop3Shell.menu) void rop3.paintQuickSaveBand(popup.text ?? '').catch(() => {});
        if (!(typeof rop3WaitOverlayLaid !== 'undefined' && rop3WaitOverlayLaid)) rop3PaintMissionPopupOverlay();
        else rop3WaitOverlayLaid = false;
      } catch (error) { canvas.dataset.rop3HostError = String(error?.message ?? error); }
    }
    let rop3MissionPopBusy = false;
    let rop3MissionPopShown = false;
    // Latest MissionData_drawPop op list, kept so the toast can be re-laid LAST
    // over every owner surface frame (MainFrame_Render @0x6e654: element
    // Render, then tail-call MissionData_drawPop @0x349e0).
    let rop3MissionPopOps = null;
    // Owner surface paints are asynchronous in the port (bag/menu/notebook
    // painters return promises); the toast waits for the active frame's paint
    // to complete instead of landing underneath it.
    let rop3MissionPopOwnerPaints = 0;
    function rop3PaintMissionPopOps(ops) {
      if (!ops || !ops.length) return;
      const audit = paintRoP3MissionPop(renderer.ctx, ops, {
        cm: rop3HostArt?.banks?.['i/MGR_CM'] ?? null,
        font: rop3HostArt?.font ?? null,
        text: (op) => (op.role === 'title'
          ? rop3ShellCatalog(getMissionTitle, op.missionId)
          : rop3ShellText(op.bank, op.textId)),
      }, { policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() });
      canvas.dataset.rop3MissionPopPaint = JSON.stringify(audit);
    }
    /** Re-lay the current toast on top of a just-painted owner surface. */
    function rop3MissionPopOverOwner() {
      if (!rop3MissionPopShown || !rop3MissionPopOps) return;
      try { rop3PaintMissionPopOps(rop3MissionPopOps); } catch (error) { canvas.dataset.rop3HostError = String(error?.message ?? error); }
    }
    function rop3OwnerPaintStart() { rop3MissionPopOwnerPaints += 1; }
    function rop3OwnerPaintDone() {
      if (rop3MissionPopOwnerPaints > 0) rop3MissionPopOwnerPaints -= 1;
      if (rop3MissionPopOwnerPaints === 0) rop3MissionPopOverOwner();
    }
    function rop3MissionPopPaint(draw) {
      // [P3-S21-05] MainFrame_Render @0x6e654 tail-calls MissionData_drawPop
      // @0x6e674 after EVERY owner Render: there is no _bInGame gate, so the
      // main-menu collection screen (CollMain_Proc @0x8da30 awards missions
      // 16/17/18 there) shows its toast over the owner's frame like any
      // in-game owner.
      if (rop3MissionPopBusy || (!draw && !rop3MissionPopShown)) return;
      const loaderOwnerPainted = typeof rop3 !== 'undefined' && rop3?.session?._hostRunLoaderLeg === true;
      let snap = null;
      if (rop3GameStarted) {
        try { snap = rop3.session?.snapshot?.(); } catch { snap = null; }
      }
      if ((snap && snap.wait !== null && snap.wait !== undefined)
        || (rop3GameStarted && typeof rop3Host !== 'undefined' && !!rop3Host?.saves?.quickSavePopup)) {
        const waitOps = draw ? describeRoP3MissionPopDraw(draw, { policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() }) : [];
        rop3WaitOverlayPop = draw ? waitOps : null;
        rop3WaitOverlayLaid = false;
        rop3MissionPopOps = waitOps.length ? waitOps : null;
        rop3MissionPopShown = !!draw;
        // [P3-S21-02] MainFrame_Render @0x6e654 runs the owner Render first and
        // only then tail-calls MissionData_drawPop @0x6e674, so the award
        // frame's toast is laid over the wait frame that just painted. Later
        // frames re-lay it from rop3PaintWaitOverlays after their own repaint.
        if (draw && waitOps.length && !rop3Mini && !(typeof rop3MissionPopOwnerPaints === 'number' && rop3MissionPopOwnerPaints > 0)) {
          try {
            if (typeof rop3PaintMissionPopupOverlay === 'function') rop3PaintMissionPopupOverlay();
            else if (typeof rop3PaintMissionPopOps === 'function') rop3PaintMissionPopOps(waitOps);
            else {
              const audit = paintRoP3MissionPop(renderer.ctx, waitOps, {
                cm: rop3HostArt?.banks?.['i/MGR_CM'] ?? null,
                font: rop3HostArt?.font ?? null,
                text: (op) => (op.role === 'title'
                  ? rop3ShellCatalog(getMissionTitle, op.missionId)
                  : rop3ShellText(op.bank, op.textId)),
              }, { policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() });
              canvas.dataset.rop3MissionPopPaint = JSON.stringify(audit);
            }
            rop3WaitOverlayLaid = true;
          } catch (error) { canvas.dataset.rop3HostError = String(error?.message ?? error); }
        }
        return;
      }
      rop3WaitOverlayPop = null;
      rop3WaitOverlayLaid = false;
      rop3MissionPopShown = !!draw;
      const ops = describeRoP3MissionPopDraw(draw, { policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() });
      rop3MissionPopOps = ops.length ? ops : null;
      // Title/MainMenu owners and the completed lw3 loader callback: their own
      // paint is the frame base (MainFrame_Render @0x6e66c), and the slice
      // already awaited it, so the drawPop tail (@0x6e674) composites
      // immediately. A menu owner paint still in flight composites via its
      // owner tail (rop3MissionPopOverOwner on rop3OwnerPaintDone) instead.
      if (!rop3GameStarted || loaderOwnerPainted) {
        if (typeof rop3MissionPopOwnerPaints !== 'undefined' && rop3MissionPopOwnerPaints > 0) return;
        if (ops.length) {
          try {
            if (typeof rop3PaintMissionPopOps === 'function') rop3PaintMissionPopOps(ops);
            else {
              const audit = paintRoP3MissionPop(renderer.ctx, ops, {
                cm: rop3HostArt?.banks?.['i/MGR_CM'] ?? null,
                font: rop3HostArt?.font ?? null,
                text: (op) => (op.role === 'title'
                  ? rop3ShellCatalog(getMissionTitle, op.missionId)
                  : rop3ShellText(op.bank, op.textId)),
              }, { policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() });
              canvas.dataset.rop3MissionPopPaint = JSON.stringify(audit);
            }
          } catch (error) { canvas.dataset.rop3HostError = String(error?.message ?? error); }
        }
        return;
      }
      rop3MissionPopBusy = true;
      // MainFrame_Render @0x6e654 renders the active element and then
      // unconditionally tail-calls MissionData_drawPop @0x6e674: the toast is
      // above the bag, menus and minigames too, and its animation keeps
      // running while one of them owns the screen.
      const paintOverActive = () => {
        if (!ops.length) return;
        if (typeof rop3PaintMissionPopOps === 'function') { rop3PaintMissionPopOps(ops); return; }
        // Extracted-slice harness fallback (the production closure always owns
        // the helper): same native pen, no new free binding.
        const audit = paintRoP3MissionPop(renderer.ctx, ops, {
          cm: rop3HostArt?.banks?.['i/MGR_CM'] ?? null,
          font: rop3HostArt?.font ?? null,
          text: (op) => (op.role === 'title'
            ? rop3ShellCatalog(getMissionTitle, op.missionId)
            : rop3ShellText(op.bank, op.textId)),
        }, { policy: (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))() });
        canvas.dataset.rop3MissionPopPaint = JSON.stringify(audit);
      };
      if (rop3Mini || rop3Shell.menu || rop3Shell.leaf || rop3Shell.collection || rop3Shell.front || rop3Shell.titleLeaf) {
        // MainFrame_Render's order: the active element's Render runs first,
        // then MissionData_drawPop. Chain after the in-flight element paint.
        void rop3ActivePaintTail.then(() => {
          try { paintOverActive(); } catch (error) { canvas.dataset.rop3HostError = String(error?.message ?? error); }
          rop3MissionPopBusy = false;
        });
        return rop3ActivePaintTail;
      }
      return rop3RenderRoomWithBand()
        .then(paintOverActive)
        .catch((error) => { canvas.dataset.rop3HostError = String(error?.message ?? error); })
        .finally(() => { rop3MissionPopBusy = false; });
    }
    // One native in-game GameMenu frame per 50 ms slice (GameMenu_drawDefaultBg
    // @0x56a3c + changeGmUiFrm LAST): the machines step HERE, so the open
    // (state 1, 6 frames) and tab cursor (state 4, 3 frames) run at native pace.
    let rop3GameMenuBusy = false;
    let rop3ShellPendingTap = null; // the GameMenu element's stu act slot
    function rop3DeferShellTap(lx, ly) {
      const menu = rop3Shell.menu;
      const leaf = rop3Shell.leaf;
      let act = -1;
      try {
        const bankAct = typeof rop3BankAct === 'function' ? rop3BankAct : null;
        const leafAct = typeof rop3LeafBankAct === 'function' ? rop3LeafBankAct : null;
        if (leaf) {
          if (leaf.kind === 'sys' && leaf.subLeaf === 'quit') {
            const preGameNoPatch = typeof rop3GameStarted === 'boolean' && !rop3GameStarted
              && !(typeof rop3PatchEnabled === 'function' && rop3PatchEnabled('ROP3-B08', 'rop3DeferShellTap', { sub: 'quit' }));
            act = bankAct ? bankAct(preGameNoPatch ? 'td/T_D_MM' : 'td/T_D_GM', 0x18, lx, ly) : -1;
          } else if (leaf.kind === 'mission' && leaf.nb) {
            act = bankAct ? bankAct('td/T_D_IG', leaf.nb.tdPage, lx, ly) : -1;
          } else if (leaf.nb && bankAct) {
            const nb = leaf.nb;
            // ORIGINAL-BUG P3-S07-R2-13: Title-side TimeLine retains td/T_D_MM loaded by MainMenu_loadRes
            const bank = (!rop3GameStarted && leaf.kind === 'timeline') ? 'td/T_D_MM' : 'td/T_D_GM';
            const pageMap = {
              char: [3, nb.charTouchPage ?? 4],
              charinfo: [6],
              chardsc: [7],
              keyword: nb.kwTouchPages ?? [8, 9],
              keyworddsc: [nb.kdscTouchPage ?? 0xa],
            };
            for (const p of pageMap[nb.view] ?? [0xc, 0xd]) {
              act = bankAct(bank, p, lx, ly);
              if (act !== -1) break;
            }
          } else if (!leaf.subLeaf && leafAct) {
            act = leafAct(leaf.kind, lx, ly)?.act ?? -1;
          }
        }
      } catch {
        act = -1;
      }
      // [S08-V01-STALE-ACT] This press supersedes a retained manual-save
      // point (stuOnEvent @0x8fc5c overwrites the live act on every press, hit
      // or miss): void the older snapshot so the render consumes the touch
      // once, through this shell slot.
      if (typeof rop3Host !== 'undefined') rop3Host?.saves?.supersedePendingTouch?.();
      rop3ShellPendingTap = { menu, leaf, gen: leaf?.touchGen ?? 0, act, lx, ly };
      canvas.dataset.rop3MenuTap = `shell:queued:${lx},${ly}`;
      return 'queued';
    }
    function rop3ShellMenuSettled() {
      const paper = rop3Shell.menu?.paper;
      return !!paper && !isMovingPaperMot(paper.paperMot);
    }
    function rop3GameMenuSlice() {
      const menu = rop3Shell.menu;
      if (!menu || rop3GameMenuBusy || (!menu.snapshot && !menu.outOfGame)) return;
      if (!menu.outOfGame) {
        if (menu.firstPaint) {
          menu.firstPaint = false;
        } else {
          rop3.session?.mainFrameProcess?.();
        }
      }
      rop3GameMenuBusy = true;
      if (menu.outOfGame) {
        // [P3-S21-01] the out-of-game menu paint is part of this timer frame too: it is
        // tracked like every owner paint so the frame stays open until it has landed.
        if (typeof rop3OwnerPaintStart === 'function') rop3OwnerPaintStart();
        const trackOutPaint = typeof rop3TrackActivePaint === 'function' ? rop3TrackActivePaint : (p) => p;
        trackOutPaint(rop3.paintCollectionFrame({
          paper: menu.paper,
          describe: () => [['GameMenu_drawDefaultBg']],
          text: rop3NotebookTextOf, cat: rop3Catalogs, mainSel: 2,
        })
          .then((r) => {
            const events = menu.ui.changeGmUiFrm();
            const d = canvas.dataset;
            if (events.includes('closed') && rop3Shell.menu === menu) {
              rop3CloseGameMenu(menu.closing ?? 'fade');
              return;
            }
            if (events.includes('opened')) d.rop3MenuUi = `${menu.uiFrom}->${menu.ui.gmUiState}:opened`;
            const to = events.find((e) => e.startsWith('to-'));
            if (to) d.rop3MenuUi = `${menu.uiFrom}->${menu.ui.gmUiState}:${to}`;
            d.rop3MenuFrame = JSON.stringify({ state: menu.ui.gmUiState, paper: r.paperMot });
          })
          .catch((error) => { canvas.dataset.rop3MenuError = String(error?.message ?? error); })
          .finally(() => { rop3GameMenuBusy = false; if (typeof rop3OwnerPaintDone === 'function') rop3OwnerPaintDone(); }));
        return;
      }
      // TimeLine_KeyProc @0x59f6c runs in the Process phase, before this
      // frame's Render: a held tab key (GameMenu_LeftRight @0x56318 ->
      // GameMenu_select @0x55ce0) installs the destination owner, and
      // MainFrame_Render @0x6e66c dispatches the NEW owner the same frame.
      // Run the hold step before choosing any leaf-plan branch, then re-read
      // the live leaf and paint its full plan (opt/sys/notebook) at once.
      let leaf = rop3Shell.leaf;
      if (leaf?.nb && ['char', 'keyword', 'timeline'].includes(leaf.kind)) {
        rop3NbHoldStep(rop3WallNow()); // the KeyProc frame over a held key
        leaf = rop3Shell.leaf;
      }
      const paintGen = leaf?.touchGen ?? 0;
      // [S19-V02] MainFrame_Process @0x6e4d8 runs for EVERY timer callback of the GameMenu owner: a
      // select parked under the menu keeps its prompt arrow on that same word (EventMgr_drawDnArrow
      // @0x42214), so this frame steps it. The closing repaint (rop3CloseGameMenu) steps nothing more.
      try { rop3.stepOwnerFrame?.(); } catch { /* shared MainFrame_Process counter */ }
      let leafPlan = null;
      if (leaf?.kind === 'sys' && leaf.subLeaf === 'quit' && leaf.yesno) {
        leaf.cm ??= { action: 3, cell: 0 };
        leafPlan = {
          kind: 'quit', yesSel: leaf.yesno.isYesNoLSel ? 1 : 0, cm: leaf.cm,
          body: rop3ShellText('t/T_GM', 6) ?? '', yes: rop3ShellText('t/T_SYS', 0) ?? '', no: rop3ShellText('t/T_SYS', 1) ?? '',
        };
      } else if (leaf?.kind === 'sys' && leaf.subLeaf === 'help' && leaf.help) {
        const step = rop3OptionCells()[7] === 1 ? 6 : 2; // MenuFrame_initPageText @0x7824c: 스크롤 (_iOptionSel[7])
        const lines = rop3HelpLines(leaf.help.page);
        leaf.help.lines = lines;
        leaf.help.maxScroll = rop3HelpPageScroll(lines, { step });
        if (leaf.help.scroll < 0 || leaf.help.scroll > leaf.help.maxScroll) {
          leaf.help.scroll = Math.max(0, Math.min(leaf.help.maxScroll, leaf.help.scroll));
        }
        leafPlan = {
          kind: 'help', page: leaf.help.page, scroll: leaf.help.scroll,
          title: rop3ShellText('t/T_HELP_Android', 0) ?? '',
          pageText: rop3ShellText('t/T_HELP_Android', leaf.help.page + 1) ?? '',
          step,
        };
      } else if (leaf?.kind === 'opt' && leaf.st) {
        leafPlan = { kind: 'opt', st: leaf.st, text: (id) => rop3ShellText('t/T_SYS', id) ?? '' };
      } else if (leaf?.nb && ['char', 'keyword', 'timeline'].includes(leaf.kind)) {
        leafPlan = rop3NbLeafPlan(leaf);
      } else if (leaf?.kind === 'sys' && !leaf.subLeaf) {
        leaf.cm ??= { action: 1, cell: 0 }; // SysMenu_OnMsgOpen @0x5561c: changeCMCursorEff(0, 1)
        const popup = rop3Host.saves.quickSavePopup;
        leafPlan = {
          kind: 'sys', curSel: leaf.cursor ?? 0, cm: leaf.cm,
          labels: [0, 1, 2, 3].map((i) => rop3ShellText('t/T_GM', i) ?? ''),
          saving: popup ? { text: popup.text ?? '' } : null,
        };
      }
      if (typeof rop3OwnerPaintStart === 'function') rop3OwnerPaintStart();
      const trackGmPaint = typeof rop3TrackActivePaint === 'function' ? rop3TrackActivePaint : (p) => p;
      trackGmPaint(rop3.paintGameMenuFrame({ ui: menu.ui, paper: menu.paper, tab: menu.tab, isMain: !rop3Shell.leaf, snapshot: menu.snapshot, leaf: leafPlan })
        .then((r) => {
          if (leafPlan && r.cm && rop3Shell.leaf === leaf) leaf.cm = r.cm;
          if (leafPlan?.kind === 'help' && leaf.help && leaf.help.page === leafPlan.page && Number.isInteger(r.helpLines)) {
            leaf.help.lines = r.helpLines;
          }
          const d = canvas.dataset;
          if (r.events.includes('closed')) {
            if (rop3Shell.menu === menu) {
              if (typeof rop3ShellPendingTap !== 'undefined') rop3ShellPendingTap = null; // the closing element drops the stored act
              rop3CloseGameMenu(menu.closing ?? 'fade');
              return;
            }
          }
          // Render tail: every GameMenu owner's Render draws first and only
          // then consumes the stored act (OptMainMenu_Render @0x58f24,
          // HelpMenu_Render @0x56efc, SysMenu_Render @0x571b0).
          // The stored act belongs to one touch-page generation (stuSetPage @0x90154 ->
          // MainFrame_ElementPointXY @0x6e298 -> MainFrame_initTouchPoint @0x6e1d8 ->
          // stuInitActCode): an owner/page change drops it, and a paint that began on an
          // older owner/page can never consume the act of the new one.
          if (rop3Shell.menu === menu && typeof rop3ShellPendingTap !== 'undefined' && rop3ShellPendingTap) {
            const curGen = rop3Shell.leaf?.touchGen ?? 0;
            if (rop3ShellPendingTap.menu !== menu || rop3ShellPendingTap.leaf !== rop3Shell.leaf || (rop3ShellPendingTap.gen ?? 0) !== curGen) {
              rop3ShellPendingTap = null;
            } else if (rop3Shell.leaf !== leaf || paintGen !== curGen) {
              // in-flight paint of an older page: the act stays stored for the next render
            } else {
              const tap = rop3ShellPendingTap;
              rop3ShellPendingTap = null;
              // [S08-V01-STALE-ACT] While a manual notice stands over the
              // System list, SysMenu_Render (the pump save phase) is the sole
              // touch consumer (ProcessSave @0x5703c, touch check @0x571b0): a
              // queued shell act is always older than the notice (the shell
              // route cannot run while it stands), so it is dropped here and
              // never dispatched. A sys subleaf owns its own touch, so
              // Help/Quit taps still dispatch.
              const manualSaveOwnsSysTouch = Boolean(typeof rop3Host !== 'undefined'
                && rop3Shell?.leaf?.kind === 'sys' && !rop3Shell.leaf.subLeaf
                && rop3Host?.saves?.quickSavePopup && rop3Host.saves.quickSavePopup.deferred !== true
                && rop3Host?.saves?.quickSaveState === 0);
              if (!manualSaveOwnsSysTouch) {
                const out = rop3Shell.leaf ? rop3LeafTap(tap.lx, tap.ly, tap.act) : rop3GameMenuTap(tap.lx, tap.ly);
                canvas.dataset.rop3SoftkeyTap = `${tap.lx},${tap.ly}:shell:${out}`;
                if (out === 'paper-moving' && rop3Shell.menu === menu && rop3Shell.leaf === leaf) {
                  rop3ShellPendingTap = tap; // the act stays stored
                }
              }
            }
          }
          if (r.events.includes('opened')) d.rop3MenuUi = `${menu.uiFrom}->${menu.ui.gmUiState}:opened`;
          const to = r.events.find((e) => e.startsWith('to-'));
          if (to) d.rop3MenuUi = `${menu.uiFrom}->${menu.ui.gmUiState}:${to}`;
          d.rop3MenuFrame = JSON.stringify({ state: r.state, paper: r.paperMot });
        })
        .catch((error) => { canvas.dataset.rop3MenuError = String(error?.message ?? error); })
        .finally(() => { rop3GameMenuBusy = false; if (typeof rop3OwnerPaintDone === 'function') rop3OwnerPaintDone(); }));
    }
    // QuickSave_Render @0x532c8: GameFrame_Render then the mode-3 band + the
    // outlined notice, every frame while the in-room save popup is up; one
    // more room repaint clears it. (Inside the GameMenu the SysMenu leaf
    // draws its own save band — rop3GameMenuSlice.)
    let rop3QuickSaveBusy = false;
    let rop3QuickSaveShown = false;
    function rop3QuickSaveBandSlice() {
      const popup = rop3Host.saves.quickSavePopup;
      if (!rop3GameStarted || rop3Mini || rop3Shell.menu || rop3QuickSaveBusy || (!popup && !rop3QuickSaveShown)) return;
      let snap; try { snap = rop3.session.snapshot(); } catch { return; }
      // QuickSave_Render @0x532c8: EventMgr_Render @0x53398 draws the current
      // event frame (the background interpreter's yield/delay tail included)
      // and control falls through to the band at 0x53300 unconditionally.
      // The dialogue/select/closeUp frames paint their own EventMgr_Render and
      // rop3PaintWaitOverlays rides the band on top; a yield/delay room frame
      // is repainted here.
      if (snap.wait !== null && snap.wait !== 'yield' && snap.wait !== 'delay') return;
      if (snap.eventCleanupState === 4) return;
      rop3QuickSaveBusy = true;
      rop3QuickSaveShown = !!popup;
      const text = popup?.text ?? '';
      if (typeof rop3OwnerPaintStart === 'function') rop3OwnerPaintStart();
      const trackQsPaint = typeof rop3TrackActivePaint === 'function' ? rop3TrackActivePaint : (p) => p;
      trackQsPaint(rop3RenderRoomWithBand()
        .then(() => (popup ? rop3.paintQuickSaveBand(text) : null))
        .catch((error) => { canvas.dataset.rop3SaveError = String(error?.message ?? error); })
        .finally(() => { rop3QuickSaveBusy = false; if (typeof rop3OwnerPaintDone === 'function') rop3OwnerPaintDone(); }));
    }
    function rop3MissionPopSlice() {
      try {
        rop3MissionPopDrain();
        const draw = stepRoP3MissionPop(rop3MissionPop, canvas.width || 240);
        canvas.dataset.rop3MissionPop = draw ? JSON.stringify(draw) : 'idle';
        return rop3MissionPopPaint(draw);
      } catch (error) {
        canvas.dataset.rop3HostError = String(error?.message ?? error);
      }
      return undefined;
    }
    /** TimeLine_OnMsgOpen @0x54fb4 calls GameFrame_PlaytimePause(1) @0x4fc94
     *  without any _bInGame test. On a never-stamped clock (+0x60 still 0 on
     *  a cold title) the fold adds epoch-scale time (P3-P3L3-01); a stamped
     *  running clock folds only the real interval its anchor holds, which is
     *  the ending/title leak reproduced by P3-S15-R2-02. */
    function rop3PauseForTitleTimeline(g) {
      if (!g || typeof rop3GameStarted === 'undefined' || rop3GameStarted
        || typeof rop3PlayClock !== 'object' || rop3PlayClock === null
        || rop3PlayClock.paused !== 0 || typeof playtimePauseRoP3 !== 'function') return false;
      // ORIGINAL-BUG P3-P3L3-01: TimeLine_OnMsgOpen @0x54fb4 calls GameFrame_PlaytimePause(1) @0x4fc94 without _bInGame check, adding epoch ms from unstarted stamp 0 to _lPlayTime and setting mission 9
      if (typeof rop3PatchEnabled === 'function' && rop3PatchEnabled('ROP3-B01', 'rop3PauseForTitleTimeline')) {
        return false;
      }
      if (rop3PlayClock.started !== true) {
        rop3PlayClock.runMs = typeof rop3WallNow === 'function' ? rop3WallNow() : Math.trunc(Date.now());
      }
      playtimePauseRoP3(rop3PlayClock, g, 1);
      return true;
    }
    function rop3PlaytimeSlice(dtMs) {
      const loading = typeof rop3LoadingRes !== 'undefined' && !!rop3LoadingRes;
      // Out of game, MainMenu_initVal @0x6f730 never writes frame+0x68.
      // A latch that is already running keeps accruing (loader5 left it
      // running: P3-S15-R2-02). A paused latch stays paused until an in-game
      // EventMgr_Render calls PlaytimePause(0); the empty title shell must
      // not resume it. A cold title (stamp still 0) accrues nothing.
      if (!rop3GameStarted && !loading) {
        if (!(rop3PlayClock && rop3PlayClock.started === true && rop3PlayClock.paused === 0)) return;
        try { playtimeAdvanceRoP3(rop3PlayClock, dtMs, (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))()); }
        catch (error) { canvas.dataset.rop3HostError = String(error?.message ?? error); }
        return;
      }
      const leaf = rop3Shell.leaf;
      const savePopup = rop3Host.saves.quickSavePopup;
      const saveState = rop3Host.saves.status?.().quickSaveState;
      // ORIGINAL-BUG P3-S15-R2-02: QuickSave_Render @0x532c8 calls ProcessSave
      // @0x5337c, then tests _iQuickSaveState (GOT 0xa6c -> 0xbcdb2) at
      // @0x53380-@0x53398. State 1 calls EventMgr_Render @0x4bfe4 on that same
      // render, including the first 3->2 frame; EventMgr_Render @0x4c00c sees
      // +0x68 and calls GameFrame_PlaytimePause(0) @0x4c258. The notice, the
      // ending tail and the title after it keep the clock RUNNING. State 0
      // takes @0x533ac and does not resume.
      const scriptedRunning = !!savePopup && saveState === 1
        && !(typeof rop3PatchEnabled === 'function' && rop3PatchEnabled('ROP3-B17', 'rop3PlaytimeSlice:scriptedSave'));
      const paused = rop3Shell.menu !== null
        || (leaf !== null && (leaf.fromMenu === true || leaf.kind === 'mission' || leaf.kind === 'timeline'))
        || (!!savePopup && !scriptedRunning);
      try {
        const wasPaused = rop3PlayClock.paused;
        playtimePauseRoP3(rop3PlayClock, rop3.session.game, paused);
        // PlaytimePause(0) @0x4fd08 restamps the anchor too: the first
        // resumed slice owns no time from before the modal closed.
        if (!wasPaused) {
          playtimeAdvanceRoP3(rop3PlayClock, dtMs, (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))());
          if (loading && typeof rop3LoadAccruedMs === 'number') rop3LoadAccruedMs += dtMs;
        }
      } catch (error) {
        canvas.dataset.rop3HostError = String(error?.message ?? error);
      }
    }
    let rop3RoomWallPendingMs; // real ms since the last slice (rop3Pump)
    let rop3PlayWallPendingMs; // real ms since the last playtime fold (rop3Pump)
    let rop3PlayWallCreditMs = 0; // load ms already folded, still inside the pending wall delta
    let rop3RoomWallFracMs = 0; // sub-ms remainder carried to the next slice
    let rop3ShowRoomAnchorMs = null; // GameFrame_ShowNotify TimerPause(0) restamp (@0x50114/@0x4fe1c)
    /** [P3-S21-07] EventMgr_Render @0x4bfe4 draws the terminal the current
     *  tick just entered: gameover @0x4c040-@0x4c048 -> drawGameOver @0x4c270
     *  (loadGameOver @0x43914) and staff @0x4c04c-@0x4c054 -> drawStaff
     *  @0x4c264 (loadStaff @0x4637c), in the same Render. Returns true when the
     *  frame was a terminal frame and has been painted. */
    function rop3DrawTerminalFrame(live) {
      if (live.wait !== 'gameover' && live.wait !== 'credits') return false;
      // One terminal frame at the live timer period (the menu cadence, 50 ms;
      // the adapter rejects anything shorter).
      const terminalFrameMs = Math.max(50, typeof rop3FramePeriodMs === 'number' && Number.isFinite(rop3FramePeriodMs) ? rop3FramePeriodMs : 50);
      const finish = () => {
        if (typeof rop3MissionPopSlice === 'function') rop3MissionPopSlice();
        if (typeof rop3WaitOverlayLaid !== 'undefined' && rop3WaitOverlayLaid) rop3WaitOverlayLaid = false;
        else if (typeof rop3PaintWaitOverlays === 'function') rop3PaintWaitOverlays();
        if (typeof publishRoP3VmState === 'function') publishRoP3VmState();
        try { rop3Host.audio.poll(); } catch { /* reducer */ }
        return true;
      };
      if (live.wait === 'gameover') {
        if (typeof ensureRoP3GameOverMount === 'function') ensureRoP3GameOverMount();
        rop3Host.gameover.tick(terminalFrameMs);
        if (rop3Host.gameover.status().freed) {
          rop3Host.gameover.unmount();
          const refresh = typeof refreshRoP3RoomAfterTerminal === 'function' ? refreshRoP3RoomAfterTerminal() : null;
          if (refresh && typeof refresh.then === 'function') return refresh.then(finish);
        } else { try { rop3Host.gameover.paint(); } catch { /* best-effort paint */ } }
      } else {
        if (typeof ensureRoP3CreditsMount === 'function') ensureRoP3CreditsMount();
        rop3Host.credits.tick(terminalFrameMs);
        const crStatus = rop3Host.credits.status();
        if (crStatus.freed) {
          rop3Host.credits.unmount();
          const refresh = typeof refreshRoP3RoomAfterTerminal === 'function' ? refreshRoP3RoomAfterTerminal() : null;
          if (refresh && typeof refresh.then === 'function') return refresh.then(finish);
        } else { try { rop3Host.credits.paint(); } catch { /* best-effort paint */ } }
      }
      return finish();
    }
    async function rop3GameSlice() {
      if (rop3SliceBusy) return;
      // [P3-S21-01] timerCB @0x7ea48 runs one Process/Render/flush transaction per
      // timer delivery and MyTimer_setTimerAfterPaint @0x7e94c re-arms only after it:
      // both out-of-game owner paints (front/collection/title/menu leaves) and in-game
      // slices hold rop3SliceBusy, so rop3Pump runs no second frame while pending.
      rop3SliceBusy = true;
      try {
        try { rop3.stepMainFrame?.(); } catch { /* shared MainFrame_Process counter @0x6e4d8 */ }
        // [S19-05] The timer callback after LoadFrame_setLoadWhat(3) (StartMenu_select @0x8ee28,
        // InitComp_KeyPressed @0x8e348, RestartSaved_KeyPressed @0x8e380): LoadFrame_Process
        // @0x6d8cc owns this whole frame (no title tick, no room slice). `typeof` / `?.` so an
        // extracted pre-game slice with no boot binding does not throw ReferenceError.
        const pendingRun = typeof rop3 !== 'undefined' ? rop3?.session?._hostPendingRunStart : null;
        if (pendingRun != null && !rop3GameStarted) {
          rop3.session._hostPendingRunStart = null;
          rop3.session._hostRunLoaderLeg = true;
          try {
            await startRoP3Run(pendingRun);
            if (typeof rop3ActivePaintTail !== 'undefined' && rop3ActivePaintTail) await rop3ActivePaintTail;
            if ((typeof gate !== 'undefined' && !gate.isCurrent(token)) || (typeof rop3AppHidden !== 'undefined' && rop3AppHidden)) return;
            // MainFrame_Render @0x6e654: after LoadFrame_Process @0x6d964 and
            // LoadFrame_Finalize @0x6d894 install and render the new owner
            // (@0x6e66c), @0x6e674 unconditionally tail-calls MissionData_drawPop
            // (@0x349e0) before timerCB @0x7ea98/@0x7ea9c flushes and polls audio.
            if (typeof rop3MissionPopSlice === 'function') rop3MissionPopSlice();
          } finally {
            rop3.session._hostRunLoaderLeg = false;
          }
          try { rop3Host.audio.poll(); } catch { /* reducer */ }
          return;
        }
        // real ms of this slice (consumed every slice, so time spent in waits whose
        // clocks are paused is never charged later); no pump -> the 50 ms frame.
        // MC_knlCurrentTime is integer ms: whole ms are charged, the fraction carries.
        const pendingMs = typeof rop3RoomWallPendingMs === 'number' && Number.isFinite(rop3RoomWallPendingMs) ? rop3RoomWallPendingMs : null;
        const sliceWallMs = pendingMs === null ? 50 : Math.floor(pendingMs);
        rop3RoomWallFracMs = pendingMs === null ? 0 : pendingMs - sliceWallMs;
        rop3RoomWallPendingMs = undefined;
        async function rop3PaintSelectBattleLayer() {
          try {
            await rop3.prepareDialogueFaces?.();
            // [battle staging] the select frame reads the same resident bank
            // (EventMgr_battleStart @0x4a0ec / Gbm_CreateGbmData @0x4a118):
            // settle it before committing, and skip the frame when its owner
            // retired mid-load (the select surface below still paints). A
            // hide (MainFrame_HideNotify @0x6e5f4 stops the timer @0x6e624
            // with no pending continuation) or a boot/menu owner change
            // retires the battle layer the same way.
            const selectStageMenu = (typeof rop3Shell !== 'undefined' && rop3Shell) ? (rop3Shell.menu ?? null) : null;
            const selectStageLeaf = (typeof rop3Shell !== 'undefined' && rop3Shell) ? (rop3Shell.leaf ?? null) : null;
            const selectStageCurrent = () => (typeof gate === 'undefined' || gate.isCurrent(token))
              && (typeof rop3AppHidden === 'undefined' || !rop3AppHidden)
              && (typeof rop3Shell === 'undefined' || !rop3Shell
                || ((rop3Shell.menu ?? null) === selectStageMenu && (rop3Shell.leaf ?? null) === selectStageLeaf));
            const battleReady = typeof rop3.prepareBattleArt === 'function'
              ? await rop3.prepareBattleArt({ isCurrent: selectStageCurrent }) : true;
            if (battleReady === true) rop3.paintBattleFrame?.({ nameOf: (src) => (src?.kind === 'char' ? rop3ShellCatalog(getCharName, src.id) : (rop3.pack3?.contentJson?.textBanks?.['t/T_GAME']?.entries?.[src?.index] ?? null)) });
          } catch (error) { canvas.dataset.rop3BattleError = String(error?.message ?? error); }
        }
        function rop3SliceRetired() {
          return (typeof gate !== 'undefined' && !gate.isCurrent(token))
            || (typeof rop3AppHidden !== 'undefined' && rop3AppHidden);
        }
        function rop3ResolvePopupFrameNo(includeMainWord) {
          if (includeMainWord && typeof rop3MainFrameWord === 'function') return rop3MainFrameWord();
          if (typeof rop3.evtClockNo === 'function') return rop3.evtClockNo();
          if (Number.isInteger(rop3.session._mainFrameCount)) return rop3.session._mainFrameCount;
          return typeof rop3.session.frameCount === 'function' ? rop3.session.frameCount() : null;
        }
        /** Paint the wait a deferred tickEvent (@0x4bf08/@0x4bf6c) has just
         *  produced in THIS scheduled EventMgr_Render frame. The caller's one
         *  session.tick already owns the frame's clock advance (@0x4c024), so
         *  this runs only the wait's own draw: drawText/drawBattleSelect
         *  @0x4c284/@0x4c368, drawEvtPopup @0x4c350, or the room render.
         *  Never tick again. */
        async function rop3PaintProducedWait(live) {
          syncRoP3SelectMount(live);
          if (live.wait === 'dialogue' && live.dialogue?.rawText) {
            syncRoP3DialoguePaging(live);
            await rop3PaintRoomAndDialogue(live.dialogue.rawText, {
              page: rop3DialoguePaging.pageIndex,
              mode: live.dialogue?.mode ?? 0,
              opcode: live.dialogue?.opcode ?? null,
              battleFace: live.dialogue?.battleFace === true,
              charId: live.dialogue?.charId ?? null,
              elapsedMs: sliceWallMs,
            });
            return;
          }
          if (live.wait === 'select') {
            await rop3PaintRoomAndDialogue(live.dialogue?.rawText ?? '');
            await rop3PaintSelectBattleLayer();
            const sliceNow = typeof rop3WallNow === 'function' ? rop3WallNow() : Date.now();
            try { rop3Host.select.paint(sliceWallMs, sliceNow); } catch (error) { canvas.dataset.rop3SelectError = String(error?.message ?? error); }
            return;
          }
          if (live.wait === 'popup') {
            // EventMgr_Render @0x4c168 isNtPopup -> @0x4c350 drawEvtPopup
            // @0x42368 over the room, in this same frame (the QuickMenu owns
            // its own notice, exactly like the held popup arm below).
            if (rop3Shell.leaf?.kind === 'item' && rop3Shell.leaf.qm) return;
            await rop3RenderRoomWithBand();
            const frameNo = rop3ResolvePopupFrameNo(false);
            const p = live.popup ?? rop3.session.popup;
            const gm = rop3Content?.textBanks?.['t/T_GM']?.entries ?? [];
            rop3.paintAcquisition(p, {
              item: (id) => rop3ShellCatalog(getRoP3ItemName, id),
              char: (id) => rop3ShellCatalog(getCharName, id),
              keyword: (id) => rop3ShellCatalog(getKeywordSubect, id),
              profile: (id) => rop3ShellCatalog(getProfileSubect, id),
              message: (id) => gm[id] ?? null,
            }, { frameNo });
            return;
          }
          if (live.wait === 'closeUp') {
            // EventMgr_Render @0x4c408 drawCloseUp @0x4684c in this frame.
            await rop3RenderRoomWithBand();
            return;
          }
          if (live.wait !== 'minigame' && live.wait !== 'gameover'
            && live.wait !== 'credits' && rop3.session.lastFrameNoDraw !== true) {
            await rop3RenderRoomWithBand();
          }
        }
        async function rop3RunPendingOpening() {
          // [P3-S21-10] The staged StartMenu/Continue lw3 request runs on THIS
          // timer frame (LoadFrame_Process @0x6d8cc: free the old owner,
          // PlaytimeStart @0x6d968, load the game and render the entry state),
          // never in the title key callback.
          const staged = rop3PendingOpening;
          rop3PendingOpening = null;
          if (typeof rop3 !== 'undefined' && rop3?.session) rop3.session._hostRunLoaderLeg = true;
          try {
            staged.resolve(staged.landing
              ? await applyRoP3RunLanding(staged.landing.decoded, staged.landing.options)
              : await beginRoP3Opening());
            if (typeof rop3ActivePaintTail !== 'undefined' && rop3ActivePaintTail) await rop3ActivePaintTail;
            if (!rop3SliceRetired()) {
              if (typeof rop3MissionPopSlice === 'function') rop3MissionPopSlice();
              try { rop3Host.audio.poll(); } catch { /* expected: reducer */ }
            }
          } catch (error) {
            staged.reject(error);
          } finally {
            if (typeof rop3 !== 'undefined' && rop3?.session) rop3.session._hostRunLoaderLeg = false;
          }
        }
        function rop3PreGameTitleStillOwner() {
          return !rop3Shell.front && !rop3Shell.collection && !rop3Shell.titleLeaf
            && rop3Shell.leaf?.kind !== 'timeline' && rop3Shell.leaf?.kind !== 'sys'
            && !rop3Shell.menu && !rop3GameStarted;
        }
        async function rop3DispatchPreGameOwner(preGameHoldStepped) {
          if (rop3Shell.front) {
            const front = rop3Shell.front;
            if (typeof rop3FrontSlice === 'function') await rop3FrontSlice();
            return !rop3SliceRetired() && rop3Shell.front === front;
          }
          if (rop3Shell.collection) {
            const cs = rop3Shell.collection;
            if (typeof rop3CollectionSlice === 'function') await rop3CollectionSlice();
            return !rop3SliceRetired() && rop3Shell.collection === cs;
          }
          if (rop3Shell.titleLeaf) {
            const leaf = rop3Shell.titleLeaf;
            if (typeof rop3TitleLeafSlice === 'function') await rop3TitleLeafSlice();
            return !rop3SliceRetired() && rop3Shell.titleLeaf === leaf;
          }
          if (rop3Shell.leaf?.kind === 'timeline') {
            const leaf = rop3Shell.leaf;
            if (typeof rop3PreGameTimeLineSlice === 'function') await rop3PreGameTimeLineSlice({ holdStepped: preGameHoldStepped });
            return !rop3SliceRetired() && rop3Shell.leaf === leaf;
          }
          if (rop3Shell.leaf?.kind === 'sys') {
            const leaf = rop3Shell.leaf;
            if (typeof rop3PreGameSysSlice === 'function') await rop3PreGameSysSlice();
            return !rop3SliceRetired() && rop3Shell.leaf === leaf;
          }
          if (rop3Shell.menu) {
            const menu = rop3Shell.menu;
            if (typeof rop3GameMenuSlice === 'function') await rop3GameMenuSlice();
            return !rop3SliceRetired() && rop3Shell.menu === menu;
          }
          try { await rop3Host.title?.tick?.(50); } catch { /* expected: title tick is best-effort */ }
          return !rop3SliceRetired() && rop3PreGameTitleStillOwner();
        }
        async function rop3RunPreGameSlice() {
          if (typeof rop3PendingOpening !== 'undefined' && rop3PendingOpening) {
            await rop3RunPendingOpening();
            return;
          }
          // timerCB @0x7ea68/@0x7ea6c: MainFrame_Process runs BEFORE
          // MainFrame_Render reads the CURRENT nBASE_Render @0x6e660-0x6e66c, so
          // a KeyProc-installed owner (TimeLine_Proc @0x5a1b4 -> TimeLine_KeyProc
          // @0x59f6c -> GameMenu_LeftRight @0x5a0dc) paints in the same tick. Run
          // the notebook KeyProc before the owner dispatch — under exactly the
          // conditions the timeline slice would run it — so a queued tab/CLR
          // transition paints the replacement owner this frame.
          let preGameHoldStepped = false;
          if (!rop3Shell.front && !rop3Shell.collection && !rop3Shell.titleLeaf
              && rop3Shell.leaf?.kind === 'timeline'
              && (typeof rop3PreGameTimeLineBusy === 'undefined' || !rop3PreGameTimeLineBusy)
              && typeof rop3NbHoldStep === 'function') {
            preGameHoldStepped = true;
            rop3NbHoldStep(typeof rop3WallNow === 'function' ? rop3WallNow() : performance.now());
          }
          if (!await rop3DispatchPreGameOwner(preGameHoldStepped)) return;
          // timerCB @0x7ea6c/0x7ea98/0x7ea9c: universal post-flush poll after
          // every active owner's paint completes (S16-12).
          if (typeof rop3ActivePaintTail !== 'undefined' && rop3ActivePaintTail) await rop3ActivePaintTail;
          // MainFrame_HideNotify @0x6e5f4 stops the timer @0x6e624 and tails
          // SM_StopSound @0x8a434: a hide that lands while the owner paint is
          // still in flight ends the frame, so its continuation must not run
          // the post-flush CheckPlayBGM @0x7ea9c.
          if (rop3SliceRetired()) return;
          // MainFrame_Render @0x6e654 tail-calls MissionData_drawPop @0x6e674
          // after the CURRENT owner's Render — including LoadFrame, MainMenu and
          // title owners (the toast keeps advancing in the menu).
          if (typeof rop3MissionPopSlice === 'function') rop3MissionPopSlice();
          try { rop3Host.audio.poll(); } catch { /* reducer */ }
        }
        if (!rop3GameStarted) {
          await rop3RunPreGameSlice();
          return;
        }
        // [S17-05] LoadFrame_Process @0x6d8cc: execute staged lw5 return in next Process phase.
        if (typeof rop3ConsumeMainMenuHandoff === 'function' && rop3ConsumeMainMenuHandoff()) {
          if (typeof rop3ActivePaintTail !== 'undefined' && rop3ActivePaintTail) await rop3ActivePaintTail;
          if ((typeof gate !== 'undefined' && !gate.isCurrent(token)) || (typeof rop3AppHidden !== 'undefined' && rop3AppHidden)) return;
          try { rop3Host.audio.poll(); } catch { /* reducer */ }
          return;
        }
        // A slice is the next EventMgr_Render logical frame: the previous
        // notice acknowledgement's one-frame input lock ends here.
        rop3.session.clearPopupAckFrame?.();
        // EventMgr_tickMovie @0x49ff8-@0x4a000: the frame after a notice OK
        // sees the closed descriptor and resumes the script. Retire at the
        // frame head so this slice dispatches/paints the next wait exactly
        // like the native Render (the OK itself pumped nothing).
        const retiredPopup = rop3.session.retireAckedPopup?.();
        // EventMgr_tickMovie @0x4bf08: the frame after a dialogue OK sees
        // textId -1 and EventMgr_tick @0x4bf6c resumes the script.
        const retiredDialogue = rop3.session.retireAckedDialogue?.();
        const retiredEventEnded = (retiredPopup || retiredDialogue) && (rop3.session.wait === null && (rop3.session.funcQueue?.length ?? 0) === 0);
        let snap;
        try { snap = rop3.session.snapshot(); } catch { return; }
        const isCleanupFrame = snap.eventCleanupState === 4;
        if (isCleanupFrame) {
          rop3.session.eventCleanupState = 0xff;
        }
        // GameFrame_Process @0x51eb8/@0x51ee0 and EventMgr_Render @0x4c27c
        // poll CheckAndPlayBGM BEFORE the frame's element work; timerCB
        // @0x7ea9c polls again after the flush. The two polls per frame are
        // what defer a released same-ID re-request by one frame (S16-16).
        // EventMgr_Render @0x4bffc-0x4c004 checks em+0x503 !== 0xff (gameover active)
        // and skips the entry poll (SM_checkAndPlayBgm @0x4c27c). The port's
        // byte is the mounted adapter: once the cleanup free retired its
        // input, the entry poll runs even though the op18 wait still holds
        // for this frame (a harness without the adapter keeps the old gate).
        const gameoverOwnsEntry = snap.wait === 'gameover'
          && rop3Host.gameover?.status?.().inputRetired !== true;
        if (!isCleanupFrame && !gameoverOwnsEntry && rop3Shell.menu === null && rop3Shell.leaf === null && !rop3Host.saves?.quickSavePopup) {
          try { rop3Host.audio.poll(); } catch { /* reducer */ }
        }
        const mapBeforeSlice = rop3.session.mapId;
        syncRoP3SelectMount(snap); // [p3-G3] the select surface mounts with the wait
        if (snap.error) { canvas.dataset.rop3State = 'blocked'; canvas.dataset.rop3VmState = 'blocked'; return; }
        // EventMgr_Proc 0x49948 consumes the latched point before Render.
        // (Extracted production slices without the EventMgr latch keep the
        // pre-S22-04 frame path: the function is then absent.)
        const eventTouch = typeof consumeRoP3EventTouch === 'function' ? consumeRoP3EventTouch() : null;
        if (eventTouch === 'popup') {
          let live;
          try { live = rop3.session.snapshot(); } catch { return; }
          if (live.wait !== 'popup') {
            // closeEvtPopup cleared the descriptor; tickMovie resumes next frame.
            const mfBeforePopupClose = rop3.session?._mainFrameCount;
            await rop3RenderRoomWithBand({ elapsedMs: sliceWallMs });
            if (rop3.session?._mainFrameCount === mfBeforePopupClose) {
              try { rop3.session.mainFrameProcess?.(); } catch { /* counter owner */ }
            }
            publishRoP3VmState();
            return;
          }
          snap = live;
        } else if (eventTouch === 'skip:0x23' || eventTouch === 'closeUp') {
          try { snap = rop3.session.snapshot(); } catch { return; }
        }
        // EventMgr_Render @0x4bfe4: checks em+0x503 (gameover @0x4c040) and em+0x5c9
        // (credits staff @0x4c04c) both at frame start AND immediately after
        // EventMgr_tickEvent @0x4c024, dispatching to drawGameOver or drawStaff
        // without painting a room frame. The check is synchronous: an ordinary
        // frame must reach its owner's Process/Render without a microtask
        // suspension (rop3Pump starts this slice with void and paints after it).
        function rop3TerminalOwner(wait) {
          if (wait === 'gameover' || rop3Host?.gameover?.status?.()?.mounted) return 'gameover';
          if (wait === 'credits' || rop3Host?.credits?.status?.()?.mounted) return 'credits';
          return null;
        }
        function finishRoP3Terminal() {
          if (typeof rop3MissionPopSlice === 'function') rop3MissionPopSlice();
          if (typeof rop3WaitOverlayLaid !== 'undefined' && rop3WaitOverlayLaid) rop3WaitOverlayLaid = false;
          else if (typeof rop3PaintMissionPopupOverlay === 'function') rop3PaintMissionPopupOverlay();
          if (typeof publishRoP3VmState === 'function') publishRoP3VmState();
          return true;
        }
        function dispatchRoP3Terminal(owner, opts = {}) {
          const terminalFrameMs = Math.max(50, typeof rop3FramePeriodMs === 'number' && Number.isFinite(rop3FramePeriodMs) ? rop3FramePeriodMs : 50);
          if (owner === 'gameover') {
            // EventMgr_tickMovie gameover arm @0x4a04c-0x4a05c: while em+0x503
            // != 0xff the opcode stays BUSY (bne @0x4a058 -> return 1 @0x49f94).
            // Render @0x4c024 ticks BEFORE the em+0x503 check @0x4c040, which
            // branches to drawGameOver @0x4c270: black fill @0x442e4 first, and
            // only then the free (0xff write @0x43568). The HINT tail resumes on
            // the NEXT frame, so the cleanup frame holds the wait: no adapter
            // teardown, no resolve, no room refresh here.
            if (isCleanupFrame && opts.allowCleanup === true) {
              const ctx2d = (typeof renderer !== 'undefined' ? renderer?.ctx : null)
                ?? (typeof canvas !== 'undefined' && typeof canvas?.getContext === 'function' ? canvas.getContext('2d') : null);
              if (ctx2d) {
                ctx2d.globalAlpha = 1;
                ctx2d.fillStyle = '#000';
                ctx2d.fillRect(0, 0, (typeof canvas !== 'undefined' ? canvas.width : 240) || 240, (typeof canvas !== 'undefined' ? canvas.height : 400) || 400);
              }
              if (typeof canvas !== 'undefined' && canvas?.dataset) {
                canvas.dataset.rop3CleanupFrame = '1';
              }
              // Native freeGameOver @0x43548 runs INSIDE this black draw (the
              // state-4 arm @0x4435c tail @0x4453c): the 0xff write @0x43568
              // releases input ownership now, while the interpreter
              // continuation (tickMovie release @0x49f70 + tick @0x4bf6c) waits
              // for the next frame. Retire the adapter's input here; the wait,
              // the teardown and the resolve still belong to the next slice.
              try { rop3Host?.gameover?.retireInputOnCleanup?.(); } catch { /* reducer */ }
              if (typeof publishRoP3VmState === 'function') publishRoP3VmState();
              return true;
            }
            if (typeof ensureRoP3GameOverMount === 'function') ensureRoP3GameOverMount();
            if (typeof rop3Host?.gameover?.tick === 'function') {
              rop3Host.gameover.tick(terminalFrameMs);
              if (rop3Host.gameover.status().freed) {
                rop3Host.gameover.unmount();
                const refresh = typeof refreshRoP3RoomAfterTerminal === 'function' ? refreshRoP3RoomAfterTerminal() : null;
                if (refresh && typeof refresh.then === 'function') return refresh.then(() => finishRoP3Terminal());
              } else {
                try { rop3Host.gameover.paint(); } catch { /* best-effort paint */ }
              }
            }
            return finishRoP3Terminal();
          }
          if (owner === 'credits') {
            if (typeof ensureRoP3CreditsMount === 'function') ensureRoP3CreditsMount();
            if (typeof rop3Host?.credits?.tick === 'function') {
              rop3Host.credits.tick(terminalFrameMs);
              const crStatus = rop3Host.credits.status();
              if (crStatus.freed) {
                rop3Host.credits.unmount();
                const refresh = typeof refreshRoP3RoomAfterTerminal === 'function' ? refreshRoP3RoomAfterTerminal() : null;
                if (refresh && typeof refresh.then === 'function') return refresh.then(() => finishRoP3Terminal());
              } else {
                try { rop3Host.credits.paint(); } catch { /* best-effort paint */ }
              }
            }
            return finishRoP3Terminal();
          }
          return false;
        }
        function maybeDispatchRoP3Terminal(wait, opts) {
          const owner = rop3TerminalOwner(wait);
          if (owner === null) return false;
          const finishPoll = (handled) => {
            if (!handled) return false;
            if (!rop3SliceRetired()) {
              try { rop3Host.audio.poll(); } catch { /* expected: audio reducer poll best-effort when audio host is absent or stubbed */ }
            }
            return true;
          };
          const termRes = dispatchRoP3Terminal(owner, opts);
          if (termRes && typeof termRes.then === 'function') return termRes.then(finishPoll);
          return finishPoll(termRes);
        }
        async function rop3PaintResumedSelectAfterTapClose(live) {
          // [P3-S21-06] The resumed script installed a select (op90 via
          // EventMgr_onFunctions @0x4aef0 -> EventMgr_setSelect @0x430c8):
          // the SAME EventMgr_Render @0x4bfe4 draws the prompt and the
          // select (@0x4c284/@0x4c32c -> drawSelect @0x491e0). Mount and
          // paint that owner now, exactly like a live select frame —
          // but without a second interpreter tick (the retire above is
          // this frame's tickEvent @0x4c024).
          syncRoP3SelectMount(live);
          rop3SelectFrameNo = (rop3SelectFrameNo + 1) % 10;
          await rop3PaintRoomAndDialogue(live.dialogue?.rawText ?? '');
          // [rop3-parity-faces] ops 87/88 inside an argument battle: Render
          // @0x4c150 draws drawBattleFace (+0x74) and drawBattleSelect (+0x75)
          await rop3PaintSelectBattleLayer();
          // EventMgr_drawSTimer @0x48ec0-@0x48ee8 reads the CURRENT wall
          // clock before @0x48ff8 draws the strip, so this frame's
          // pending interval belongs to THIS draw (S21-18).
          const sliceNow = typeof rop3WallNow === 'function' ? rop3WallNow() : Date.now();
          try { rop3Host.select.paint(sliceWallMs, sliceNow); } catch (error) { canvas.dataset.rop3SelectError = String(error?.message ?? error); }
        }
        async function rop3PaintResumedAfterTapClose(live) {
          if (live.wait === 'dialogue' && live.dialogue?.rawText) {
            syncRoP3DialoguePaging(live);
            await rop3PaintRoomAndDialogue(live.dialogue.rawText, {
              page: rop3DialoguePaging.pageIndex,
              mode: live.dialogue?.mode ?? 0,
              opcode: live.dialogue?.opcode ?? null,
              battleFace: live.dialogue?.battleFace === true,
              charId: live.dialogue?.charId ?? null,
            });
            return;
          }
          if (typeof rop3DrawTerminalFrame === 'function' && await rop3DrawTerminalFrame(live)) {
            // the resumed script entered a terminal; it drew this frame
            return;
          }
          if (live.wait === 'select') {
            await rop3PaintResumedSelectAfterTapClose(live);
            return;
          }
          if (rop3.session.lastFrameNoDraw !== true
            && !(Number.isInteger(rop3.session.game?.titleBannerStep) && rop3.session.game.titleBannerStep >= 0)) {
            const eventCompleted = live.wait === null && rop3.session?._frameWasEvent === true;
            if (!eventCompleted) {
              await rop3RenderRoomWithBand();
              rop3WaitFrameRepainted = true;
            }
          }
        }
        async function rop3HandleDialogueTapClose() {
          // [P3-S21-06] EventMgr_checkTouchPoint @0x49878 injects the
          // latched -5 during EventMgr_Proc @0x49948..@0x49958. In the
          // SAME delivery EventMgr_Render @0x4bfe4 runs tickEvent
          // @0x4c024: tickMovie @0x4bf08 finds textId -1 (initTextBox
          // @0x48b8c cleared it in the key arm @0x48c84) and @0x4bf6c
          // resumes the script, installing the next owner. Paint that
          // owner now — never a blank box with the script parked until
          // the following frame.
          if (typeof rop3.session.dialogueClosePending === 'function' && rop3.session.dialogueClosePending()) {
            rop3.session.tick(sliceWallMs, rop3PumpLastTs);
          } else {
            rop3.session.retireAckedDialogue?.();
          }
          drainRoP3Audio();
          const live = rop3.session.snapshot();
          const tapTerm = maybeDispatchRoP3Terminal(live.wait);
          if ((tapTerm && typeof tapTerm.then === 'function') ? await tapTerm : tapTerm) return;
          await rop3PaintResumedAfterTapClose(live);
          publishRoP3VmState();
        }
        async function rop3PaintDialogueTouchStep(live, extraOpts) {
          syncRoP3DialoguePaging(live);
          await rop3PaintRoomAndDialogue(live.dialogue?.rawText ?? '', {
            page: rop3DialoguePaging.pageIndex,
            mode: live.dialogue?.mode ?? 0,
            opcode: live.dialogue?.opcode ?? null,
            battleFace: live.dialogue?.battleFace === true,
            charId: live.dialogue?.charId ?? null,
            ...extraOpts,
          });
          publishRoP3VmState();
        }
        function rop3HandleDialogueTouch(curSnap) {
          // [S05-02] Process pending touch point for dialogue during EventMgr_Proc phase
          // (EventMgr_Proc @0x49924 -> checkTouchPoint @0x49878: calls EventMgr_KeyPressed(-5))
          const dialogueTouch = (typeof rop3DialogueTouchPending !== 'undefined' && rop3DialogueTouchPending !== null)
            ? rop3DialogueTouchPending
            : (rop3?.dialogueTouchPending ?? null);
          if (dialogueTouch === null) return false;
          if (typeof rop3DialogueTouchPending !== 'undefined') rop3DialogueTouchPending = null;
          if (rop3) rop3.dialogueTouchPending = null;
          if (curSnap.skipping === true) return false;
          const step = rop3AdvanceDialogueTap();
          if (step === 'page') {
            return rop3PaintDialogueTouchStep(rop3.session.snapshot(), { animate: false }).then(() => true);
          }
          if (step === 'close') {
            return rop3HandleDialogueTapClose().then(() => true);
          }
          if (!Number.isInteger(curSnap.dialogue?.dwell)) {
            return rop3PaintDialogueTouchStep(rop3.session.snapshot(), {
              elapsedMs: sliceWallMs,
              animate: true,
              advance: true,
            }).then(() => true);
          }
          return false;
        }
        async function rop3HandleDialogueDwellSlice() {
          // [rop3-parity-vm] a COUNTED box (op48/54/55 dwell != 1) closes
          // itself on the event frame clock and ignores OK. Native frame
          // order: EventMgr_Render @0x4c024 tickEvent -> tickMovie
          // (tickTextBox's setCurLineLength step, THEN the reveal test +
          // the [em+0x80] dwell @0x49f40-0x49f6c) and only then drawText.
          // The VM tick reads the reveal the PREVIOUS paint left (frame k
          // sees k glyph steps, like native), then this frame paints.
          rop3.session.tick(sliceWallMs);
          drainRoP3Audio(); // S16-11: dispatch the tick's script audio before painting
          const live = rop3.session.snapshot();
          const dwellTerm = maybeDispatchRoP3Terminal(live.wait);
          if ((dwellTerm && typeof dwellTerm.then === 'function') ? await dwellTerm : dwellTerm) return true;
          if (isCleanupFrame) {
            try { rop3.session.dialogueRevealStep?.({ consumeOnly: true }); } catch { /* expected: best-effort */ }
            return false;
          }
          if (live.wait === 'dialogue' && live.dialogue?.rawText) {
            syncRoP3DialoguePaging(live);
            await rop3PaintRoomAndDialogue(live.dialogue.rawText, {
              page: rop3DialoguePaging.pageIndex,
              mode: live.dialogue?.mode ?? 0,
              opcode: live.dialogue?.opcode ?? null,
              battleFace: live.dialogue?.battleFace === true,
              charId: live.dialogue?.charId ?? null,
              elapsedMs: null, // the tick above already advanced MC_knlCurrentTime
            });
            return false;
          }
          if (rop3.session.lastFrameNoDraw !== true
            && !(Number.isInteger(rop3.session.game?.titleBannerStep) && rop3.session.game.titleBannerStep >= 0)) {
            // [P3-S21-V01] The counted box exhausted its dwell: EventMgr_tickMovie
            // @0x49f18/@0x49f54-@0x49f6c calls EventMgr_initTextBox @0x48b8c
            // (textId -1 @0x48bb4) and EventMgr_tickEvent resumes the script on
            // this same Render (@0x4bf08-@0x4bf74). EventMgr_Render @0x4bfe4
            // then draws the active owner: the room map @0x4c294 for the next
            // delay/effect wait, and isTalkState @0x417a4 reads the negative
            // textId so no textbox is drawn. Only a true event completion
            // (@0x4c028 cmp -> @0x4c02c beq @0x4c248) returns without drawing.
            const eventCompleted = live.wait === null && rop3.session?._frameWasEvent === true;
            if (!eventCompleted) {
              await rop3RenderRoomWithBand();
              rop3WaitFrameRepainted = true;
            }
          }
          return false;
        }
        async function rop3HandleDialogueSkipSlice() {
          // Fast-forward owns progress (EventMgr_movieSkip @0x37a5c via
          // tickSkipping: dialogue waits are discarded in the same tick).
          // advanceDialogue would be a skip-gated no-op here and stall
          // the drain, so the frame is ticked, never single-stepped.
          rop3.session.tick(50);
          drainRoP3Audio(); // S16-11: the tick's op92 requests before any paint
          // EventMgr_movieSkip's op44/45 arm @0x49b6c draws the battle face
          // inside this frame's tickEvent; paint that recorded call list at
          // its native point, before Render's own draws.
          try { rop3.session.paintBattleMovieSkip?.(); } catch (error) { canvas.dataset.rop3BattleError = String(error?.message ?? error); }
          const live = rop3.session.snapshot();
          const skipTerm = maybeDispatchRoP3Terminal(live.wait);
          if ((skipTerm && typeof skipTerm.then === 'function') ? await skipTerm : skipTerm) return true;
          // EventMgr_Render @0x4c024-@0x4c02c: a tickEvent that ends the
          // event returns 0 and Render returns before every draw — the
          // framebuffer is kept for this timer frame (GameFrame_Render
          // draws the room on the following frame). That completion gate
          // is separate from the op24 lastFrameNoDraw gate.
          // EventMgr_Render @0x4c034 returns before every draw while the
          // skip byte still holds. When this frame's tickEvent stopped the
          // skip (op87 @0x4aed8 stopSkip/setSelect), Render draws the new
          // wait in the same frame (@0x4c368) after ONE clock advance.
          const skipEventCompleted = live.wait === null
            && (rop3.session.funcQueue?.length ?? 0) === 0
            && rop3.session?._frameWasEvent === true;
          if (live.skipping !== true && !skipEventCompleted) {
            // S14-03: that same Render's room paint owns the one
            // EventMgr frame step (S09-V01), so do not also step here.
            await rop3PaintProducedWait(live);
          } else {
            rop3.stepDialogueSkipClock?.(); // S09-V01: skip frame steps the event clock
          }
          return false;
        }
        async function rop3HandleDialogueClosePendingSlice() {
          // EventMgr_tickEvent @0x4bf08/@0x4bf6c: the frame after
          // keyPressedInTextBox @0x48c84 (initTextBox) or @0x48ccc
          // (initBattleTextBox) dispatches the next instruction. Render
          // then draws that result. The tick returns before the select
          // timer, so this opening frame does not also advance it.
          rop3.session.tick(sliceWallMs, rop3PumpLastTs);
          drainRoP3Audio();
          const live = rop3.session.snapshot();
          const closeTerm = maybeDispatchRoP3Terminal(live.wait);
          if ((closeTerm && typeof closeTerm.then === 'function') ? await closeTerm : closeTerm) return true;
          // Render now draws the dispatched wait (text, choice, popup or
          // close-up) in this same frame; no second clock advance.
          if (!(typeof rop3DrawTerminalFrame === 'function' && await rop3DrawTerminalFrame(live))) {
            await rop3PaintProducedWait(live);
          }
          return false;
        }
        async function rop3HandleDialogueSlice(curSnap) {
          const dlgTouch = rop3HandleDialogueTouch(curSnap);
          if ((dlgTouch && typeof dlgTouch.then === 'function') ? await dlgTouch : dlgTouch) return true;
          if (curSnap.skipping === true) return rop3HandleDialogueSkipSlice();
          if (Number.isInteger(curSnap.dialogue?.dwell)) return rop3HandleDialogueDwellSlice();
          if (isCleanupFrame) {
            try { rop3.session.dialogueRevealStep?.({ consume: true }); } catch { /* expected: best-effort */ }
            return false;
          }
          if (typeof rop3.session.dialogueClosePending === 'function' && rop3.session.dialogueClosePending()) {
            return rop3HandleDialogueClosePendingSlice();
          }
          const text = curSnap.dialogue?.rawText ?? '';
          if (text) {
            // [p3-G3] Paint the CURRENT held page (the tap/OK leg owns the
            // page cursor); the wait is never advanced here.
            syncRoP3DialoguePaging(curSnap);
            await rop3PaintRoomAndDialogue(text, {
              page: rop3DialoguePaging.pageIndex,
              mode: curSnap.dialogue?.mode ?? 0,
              opcode: curSnap.dialogue?.opcode ?? null,
              battleFace: curSnap.dialogue?.battleFace === true,
              charId: curSnap.dialogue?.charId ?? null,
              // A held frame is a whole EventMgr_Render frame: the particle
              // wall clock is MC_knlCurrentTime (ParticleOnIdle @0x85f40),
              // not the RoP3_TICK_MS constant (the frame period is 1000/fps).
              elapsedMs: sliceWallMs,
            });
          }
          return false;
        }
        async function rop3HandleSelectSlice(curSnap) {
          if (rop3Shell.menu !== null || rop3Shell.leaf !== null) {
            // [p3-G3] select-right-softkey-opens-menu: the -16 arm of
            // EventMgr_KeyPressed @0x49804 opens the GameMenu OVER the parked
            // select and pauses the clocks; while the shell owns the frame
            // the select wait holds untouched.
            // S10-11: MainFrame_Process @0x6e4d8 advances the shared counter every frame;
            // menu frames over select must keep parity for closePhase (@0x493f8).
            rop3.session.mainFrameProcess?.();
            if (rop3.session) rop3.session.gameFrameCount = rop3.session._mainFrameCount;
            return;
          }
          // [S01-04] Native EventMgr_Proc @0x49924: poll and consume latched touch via
          // EventMgr_checkTouchPoint @0x49878 before clearing with MainFrame_initTouchPoint @0x6e1d8.
          if (typeof rop3SelectTouchPending !== 'undefined' && rop3SelectTouchPending !== null) {
            const pending = rop3SelectTouchPending;
            rop3SelectTouchPending = null;
            syncRoP3SelectMount(curSnap);
            rop3Host.select.handlePointer(pending.lx, pending.ly);
          }
          // [p3-G3] The live select frame: EventMgr_Render @0x4bfe4 draws
          // map -> prompt text -> the select box (rows + cursor + STimer),
          // and the frame still ticks the native countdown
          // (advanceGameTime @ tick: timer expiry commits the cursor row,
          // the answered close-fade runs to its release). The WAIT belongs
          // to the player: taps and keys answer it through the mounted
          // select surface, never here.
          let sliceNow = null;
          if (!isCleanupFrame) {
            rop3SelectFrameNo = (rop3SelectFrameNo + 1) % 10;
            await rop3PaintRoomAndDialogue(curSnap.dialogue?.rawText ?? '');
            // [rop3-parity-faces] ops 87/88 inside an argument battle: Render
            // @0x4c150 draws drawBattleFace (+0x74) and drawBattleSelect (+0x75)
            await rop3PaintSelectBattleLayer();
            // EventMgr_drawSTimer @0x48ec0-@0x48ee8 reads the CURRENT wall clock
            // before @0x48ff8 draws the strip, so this frame's pending interval
            // belongs to THIS draw (S21-18); the tick below then keeps the
            // native post-draw close-phase progression (@0x493f8-@0x4941c).
            // S10-01 / S18-03: one draw = one wall sample (MC_knlCurrentTime,
            // the same integer wall domain as STimerPause(0) @0x428c8). The
            // painter preview and the VM banking below share this draw
            // timestamp (native bank + now - start @0x48ec0-0x48f18), never
            // the pump-to-pump slice interval or the rAF origin.
            sliceNow = typeof rop3WallNow === 'function' ? rop3WallNow() : Date.now();
            try { rop3Host.select.paint(sliceWallMs, sliceNow); } catch (error) { canvas.dataset.rop3SelectError = String(error?.message ?? error); }
          }
          // EventMgr_STimerOn/Pause/drawSTimer @0x429f8/@0x4288c/@0x48d64 read
          // MC_knlCurrentTime: the select countdown accrues the draw-time
          // interval from its own STimer anchor (same wall-clock origin as
          // selectTimerStart, so the key-to-draw interval is counted).
          if (sliceNow === null) sliceNow = typeof rop3WallNow === 'function' ? rop3WallNow() : Date.now();
          rop3.session.tick(sliceWallMs, sliceNow);
        }
        async function rop3HandlePopupSlice(curSnap) {
          // [p3-G3] popup waits hold for the OK tap / OK key
          // (dismissPopup above the EventMgr @0x49730 text wait arm).
          if ((rop3Shell.leaf?.kind === 'item' && rop3Shell.leaf.qm) || isCleanupFrame) {
            // QuickMenu_Render @0x89cfc draws the notice over the bag (rop3QuickMenuSlice).
            return;
          }
          const mfBeforePopupRoom = rop3.session?._mainFrameCount;
          // [rop3-parity-acquire] EventMgr_drawEvtPopup @0x42368 over the room
          // (the held EventMgr_Render frame owns the particle wall clock).
          await rop3RenderRoomWithBand({ elapsedMs: sliceWallMs });
          // [P3-S21-V02 / S11-04 / S19-01] MainFrame_Process @0x6e4d8 runs once per
          // timer frame: heldRenderFrame inside rop3RenderRoomWithBand steps it on
          // the live boot; a harness that stubs rop3RenderRoomWithBand steps it here.
          if (rop3.session?._mainFrameCount === mfBeforePopupRoom) {
            try { rop3.session.mainFrameProcess?.(); } catch { /* expected: counter owner */ }
          }
          const frameNo = rop3ResolvePopupFrameNo(true);
          const p = curSnap.popup ?? rop3.session.popup;
          const gm = rop3Content?.textBanks?.['t/T_GM']?.entries ?? [];
          rop3.paintAcquisition(p, {
            item: (id) => rop3ShellCatalog(getRoP3ItemName, id),
            char: (id) => rop3ShellCatalog(getCharName, id),
            keyword: (id) => rop3ShellCatalog(getKeywordSubect, id),
            profile: (id) => rop3ShellCatalog(getProfileSubect, id),
            message: (id) => gm[id] ?? null,
            // [P3-S21-V02] EventMgr_drawDnArrow @0x42204 reads the global
            // MainFrame_Get() word ([0] read at 0x42214-0x4221c, signed
            // remainder 10 at 0x42220-0x42238, draw while <= 4 at
            // 0x4223c-0x42244). No local mod-10 blink counter: the shared
            // word keeps its resets and the 1000,1001 -> 0 wrap.
          }, { frameNo });
        }
        async function rop3HandleCloseUpSlice() {
          // [P3-C20] op53 close-up hold: the player's OK (KeyPressed @0x497dc-
          // @0x497f4 clears [em+0x7c]) is the only release, but the frame still
          // runs tickMovie's close-up class @0x4a060 (BUSY while [0x7c] != 0,
          // @0x4a06c), so a released hold frees and resumes on the NEXT frame
          // (@0x4a070). The VM accrues no clock here (it banks only at room idle).
          rop3.session.tick(sliceWallMs);
          drainRoP3Audio(); // S16-11: op92 at the opcode, before the close-up repaint
          // [P3-C22] EventMgr_Render @0x4bfe4 draws EVERY hold frame: Map_drawMap @0x4c294 (hidden), then
          // drawCloseUp @0x4c408 -> @0x4684c (the load snapshot blit @0x468c8 + drawCloseUpImage @0x50b64).
          // A released hold frees on this tick (@0x4a084); paint what the resumed script parked on.
          const live = rop3.session.snapshot();
          const cuTerm = maybeDispatchRoP3Terminal(live.wait);
          if ((cuTerm && typeof cuTerm.then === 'function') ? await cuTerm : cuTerm) return true;
          if (isCleanupFrame) return false;
          if (live.wait === 'dialogue' && live.dialogue?.rawText) {
            syncRoP3DialoguePaging(live);
            await rop3PaintRoomAndDialogue(live.dialogue.rawText, {
              page: rop3DialoguePaging.pageIndex, mode: live.dialogue?.mode ?? 0, opcode: live.dialogue?.opcode ?? null,
              battleFace: live.dialogue?.battleFace === true, charId: live.dialogue?.charId ?? null,
            });
          } else {
            await rop3RenderRoomWithBand();
          }
          return false;
        }
        function rop3HandleMiniSlice() {
          if (!rop3Mini) { mountRoP3Minigame(); return; }
          if (rop3Mini.loading === true) {
            // [P3-C40] LoadFrame_Process @0x6d8cc owns the frame: no MiniGame_Render, no minigame or room clock.
            return;
          }
          if (rop3Mini.state.done) return;
          // The minigame owns the frame: a wall-clock tick for the
          // countdown plus the frame-counted rules; MiniGame_Render runs
          // the room clock while PLAY is up (RoP2 pump parity).
          // Real elapsed ms since the last mini frame (MC_knlCurrentTime); a
          // direct slice without a pump falls back to the 50 ms frame.
          const pendMs = Number.isFinite(rop3Mini.wallPendingMs) ? rop3Mini.wallPendingMs : null;
          const wallMs = pendMs === null ? 50 : Math.floor(pendMs); // integer ms (MC_knlCurrentTime)
          rop3Mini.wallPendingMs = pendMs === null ? undefined : pendMs - wallMs; // the fraction carries
          rop3Mini.clockMs += wallMs;
          const miniBeforeStep = rop3Mini;
          rop3MiniStep({ type: 'tick', nowMs: rop3Mini.clockMs, frames: 1, wallMs, roomMs: sliceWallMs, roomWallMs: sliceWallMs });
          const miniStateAfter = miniBeforeStep.state;
          if (miniStateAfter.popup === ROP3_MG_POPUP.PLAY && !miniStateAfter.done) {
            rop3Session.minigameAdvanceClock(sliceWallMs); // GameFrame_drawTimer @0x5129c also reads MC_knlCurrentTime
          } else if (!miniStateAfter.done) {
            // ORIGINAL-BUG P3-S13-07: GameFrame_ShowNotify @0x50154 unpauses chapter/R clocks on resume, so popup frames bank dwell behind the card without polling.
            // [S13-07] MiniGame_Render's popup arm (@0x7dfc8 `ldrsb popup;
            // cmn #1; bne @0x7dff8`) tails to DrawPopUp and never reaches
            // drawTimer(1) @0x7dfe8, and it never re-pauses the room clocks
            // either. A clock resumed by GameFrame_ShowNotify @0x50168/
            // @0x50174 therefore keeps RUNNING behind the card: charge the
            // visible dwell on the banking seam (a still-paused clock accrues
            // nothing, @0x500fc) and never poll — alarms/expiry wait for the
            // first room-idle drawTimer(0) after the exit. The ROOM interval
            // is the slice's, not the local minigame's: ShowNotify restamps
            // the room anchor (@0x50114/@0x4fe1c) at the show instant while
            // the minigame's own wall clock resumes on its first frame.
            try { rop3.session.bankRoP3Timers(sliceWallMs); } catch { /* expected: clock owner */ }
          }
        }
        async function rop3PaintRoomOrTimedResult(waitBefore, live) {
          // [P3-S21-04] A delay/title/ramp frame that resumes the script into a
          // text box draws that resumed box in the SAME native Render
          // (EventMgr_tickEvent -> tickMovie release -> drawText @0x4c284).
          // [S19-26] ...except on an op24 chain hand-off frame (lastFrameNoDraw), where
          // EventMgr_Render returns at @0x4c02c before drawText.
          if (isCleanupFrame || rop3.session.lastFrameNoDraw === true) return;
          if (waitBefore !== 'dialogue' && live.wait === 'dialogue' && live.dialogue?.rawText) {
            syncRoP3DialoguePaging(live);
            await rop3PaintRoomAndDialogue(live.dialogue.rawText, {
              page: rop3DialoguePaging.pageIndex,
              mode: live.dialogue?.mode ?? 0,
              opcode: live.dialogue?.opcode ?? null,
              battleFace: live.dialogue?.battleFace === true,
              charId: live.dialogue?.charId ?? null,
            });
            return;
          }
          if (Number.isInteger(rop3.session.game?.titleBannerStep) && rop3.session.game.titleBannerStep >= 0) return;
          // [P3-S21-16] EventMgr_Render @0x4c024 calls EventMgr_tickEvent; when the
          // event completes (0x4c028 cmp r0, #0 -> 0x4c02c beq 0x4c248), Render returns
          // immediately WITHOUT drawing Map or HUD. GameFrame_Render runs on the following
          // frame once its element is installed.
          const eventCompleted = waitBefore !== null && live.wait === null && rop3.session?._frameWasEvent === true;
          if (!eventCompleted) {
            await rop3RenderRoomWithBand();
            // QuickSave_Render @0x532c8 draws the EventMgr frame and then falls
            // through to the band @0x53300; the overlay tail re-applies the band
            // (and MissionData_drawPop) after this repaint, so an ending's
            // yield/delay tail keeps the notice visible.
            rop3WaitFrameRepainted = true;
          }
        }
        function rop3HandleRoomShellOverlay() {
          if (rop3Shell.leaf?.kind !== 'item' && !rop3Shell.leaf?.nb && rop3Shell.menu === null) return false;
          rop3PublishWorld3Dispatch();
          if (rop3Shell.leaf?.kind === 'item') rop3QuickMenuSlice(sliceWallMs);
          else if (rop3Shell.leaf?.nb) rop3NotebookSlice(sliceWallMs);
          else if (rop3Shell.menu !== null) rop3GameMenuSlice();
          if (typeof rop3MissionPopSlice === 'function') rop3MissionPopSlice();
          publishRoP3VmState();
          return true;
        }
        async function rop3HandleRoomOrTimedSlice(curSnap) {
          // room-idle / timed wait frame (delay, yield, screenFx, op62 title):
          // real elapsed ms for the clock cells (a direct slice without a pump
          // keeps the 50 ms frame). EventMgr_Render @0x4bfe4 ticks the script
          // (@0x4c024) and draws THIS frame (@0x4c294 / the title tail
          // @0x4c190-@0x4c1a0), so the rAF pump renders every slice, banner
          // included: the extra rAF repaints replay this plan (S21-08).
          // GameFrame_Process @0x51ef4-@0x51ef8: after the entry poll, the
          // first-draw flag SetFirstDraw @0x50338/@0x50344 arms SM_PlayBg(1) on
          // the loaded latch. It runs once per GameFrame entry, before the tick
          // that clears [gf+4] (@0x51eb8..@0x51ee0 / _parFirstDrawReset).
          if (curSnap.wait === null && (rop3.session.funcQueue?.length ?? 0) === 0
            && rop3Shell.menu === null && rop3Shell.leaf === null && !rop3Host.saves?.quickSavePopup
            && rop3.session._parFirstDraw === true) {
            // ORIGINAL-BUG P3-S16-13: the native first-draw PlayBg resurrects the loaded latch after an event's op91(-1); the port keeps it.
            try { rop3Host.audio.handle({ type: 'firstDraw' }); } catch { /* expected: reducer */ }
          }
          if (retiredEventEnded) {
            if (isCleanupFrame) rop3ApplyCleanupFrame(true);
            else await rop3RenderRoomWithBand();
            publishRoP3VmState();
            return true;
          }
          const waitBefore = curSnap.wait;
          rop3.session.tick(sliceWallMs);
          const live = rop3.session.snapshot();
          if (waitBefore === 'loader') {
            // S13-03: kind-4 loader frame reloaded resources; sync scene and nav for the resumed frame owner
            rop3.syncSceneFromVm();
            rop3ResetWorldNav();
          }
          drainRoP3Audio(); // S16-11: the tick's op92 requests before the room render
          // [P3-S21-07] EventMgr_Render @0x4bfe4 runs tickEvent @0x4c024 and then
          // reads the terminal flags on the SAME pass: gameover [em+0x503]
          // (@0x4c040-@0x4c048 -> drawGameOver @0x4c270, loadGameOver @0x43914
          // sets state/cell 0 at @0x4393c) and staff [em+0x5c9]
          // (@0x4c04c-@0x4c054 -> drawStaff @0x4c264, loadStaff @0x4637c sets
          // active at @0x4639c). A terminal the tick just entered is mounted and
          // drawn in THIS frame; no extra scheduled callback is needed.
          const roomTerm = maybeDispatchRoP3Terminal(live.wait);
          if ((roomTerm && typeof roomTerm.then === 'function') ? await roomTerm : roomTerm) return true;
          if (typeof rop3WorldNav !== 'undefined' && rop3WorldNav && rop3WorldNav.mapId === rop3.session.mapId
            && typeof rop3PublishIdleNav === 'function') rop3PublishIdleNav(rop3WorldNav);
          if (typeof rop3PublishWorldTouchResult === 'function') rop3PublishWorldTouchResult();
          if (rop3HandleRoomShellOverlay()) {
            if (isCleanupFrame) rop3ApplyCleanupFrame(true);
            return true;
          }
          await rop3PaintRoomOrTimedResult(waitBefore, live);
          return false;
        }
        function rop3ApplyCleanupFrame(active) {
          const hasCanvas = typeof canvas !== 'undefined' && canvas != null;
          if (!active) {
            if (hasCanvas && canvas.dataset) delete canvas.dataset.rop3CleanupFrame;
            return;
          }
          const ctx2d = (typeof renderer !== 'undefined' ? renderer?.ctx : null)
            ?? (hasCanvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null);
          if (ctx2d) {
            ctx2d.globalAlpha = 1;
            ctx2d.fillStyle = '#000';
            ctx2d.fillRect(0, 0, (hasCanvas ? canvas.width : 240) || 240, (hasCanvas ? canvas.height : 400) || 400);
          }
          if (hasCanvas && canvas.dataset) canvas.dataset.rop3CleanupFrame = '1';
        }
        const entryTerm = maybeDispatchRoP3Terminal(snap.wait, { allowCleanup: true });
        if ((entryTerm && typeof entryTerm.then === 'function') ? await entryTerm : entryTerm) return;
        if (snap.wait === 'dialogue') {
          if (await rop3HandleDialogueSlice(snap)) return;
        } else if (snap.wait === 'select') {
          await rop3HandleSelectSlice(snap);
        } else if (snap.wait === 'popup') {
          await rop3HandlePopupSlice(snap);
        } else if (snap.wait === 'closeUp') {
          if (await rop3HandleCloseUpSlice()) return;
        } else if (snap.wait === 'minigame' || rop3Mini) {
          rop3HandleMiniSlice();
        } else if (rop3Shell.menu === null && rop3Shell.leaf === null
          && !(snap.wait === null && rop3Host.saves?.quickSavePopup)) {
          // Native TimerPause/RTimerPause/PlaytimePause(1) while a menu leaf
          // owns the frame (GAME_MENU_OPEN_SEQUENCE): the VM holds its wait —
          // the shell machines step synchronously on input, never here.
          // [SB-03/P3-C04] The in-room QuickSave notice owns the frame
          // (QuickSave_OnMsgOpen @0x530cc pause trio, banked + frozen by the
          // machine's pauseRoP3Timers(true) seam call): the VM must NOT tick
          // here — its room-idle tail would resume + accrue + poll
          // (pauseRoP3Timers(false) + advanceGameClock) under the notice.
          // The band repaint is rop3QuickSaveBandSlice's; on dismiss the
          // room-idle arm below re-anchors with no charge for the dwell
          // (GameFrame_Process resume edge @0x51f28/34/40).
          if (await rop3HandleRoomOrTimedSlice(snap)) return;
        }
        rop3ApplyCleanupFrame(isCleanupFrame);
        // The world-touch verdict publisher is boot-module state that the
        // extracted production slices do not carry; call it only when the real
        // boot installed it.
        if (typeof rop3PublishWorldTouchResult === 'function') rop3PublishWorldTouchResult();
        rop3PublishWorld3Dispatch();
        // S13-02: prevent the unconditional slice-tail drain from consuming
        // the minigame-return header/reassert before its loader frame. A
        // loader that already swapped the map and requested another one is a
        // completed load: its header/entry/reassert drain here.
        if (!(rop3.session?.wait === 'loader'
          && (rop3.session?._rop3Loader == null || rop3.session._rop3Loader.reason === 'minigame-return'))) drainRoP3Audio();
        if (rop3ConsumeMainMenuHandoff()) return;
        rop3FinishWorldDispatchJournal();
        if (!isCleanupFrame && rop3.session.mapId !== mapBeforeSlice
          && rop3Shell.menu === null && rop3Shell.leaf === null) {
          // A pump-time transition (delay/yield pacing walks that land after
          // the tap instant): re-anchor the renderer AND the world cursor to
          // the VM's new map instead of painting/navigating the old one.
          try {
            rop3.syncSceneFromVm();
            await rop3RenderRoomWithBand();
            rop3Fx.lastMap = rop3.session.mapId;
            rop3ResetWorldNav(); // Cursor_initValue + Map_initVar on the new map
          } catch (error) {
            canvas.dataset.rop3HostError = String(error?.message ?? error);
          }
        }
        // [P3-C20] A continued run's entry tail finishes at the first true room
        // idle: re-anchor the world nav so the published camera is the live VM's
        // (the entry's op3 camera moves run AFTER its player waits).
        if (rop3Fx?.landingAnchor && rop3.session.wait === null && (rop3.session.funcQueue?.length ?? 0) === 0
          && rop3Shell.menu === null && rop3Shell.leaf === null) {
          rop3Fx.landingAnchor = false;
          rop3ResetWorldNav();
        }
        // timerCB @0x7ea6c: render -> flush -> CheckPlayBGM @0x7ea9c. This is
        // the post-flush poll of the frame just painted (the pre-poll above
        // was the next frame's Process/EventMgr poll in native order).
        if ((typeof gate !== 'undefined' && !gate.isCurrent(token)) || (typeof rop3AppHidden !== 'undefined' && rop3AppHidden)) return;
        if (typeof rop3ActivePaintTail !== 'undefined' && rop3ActivePaintTail) await rop3ActivePaintTail;
        // MainFrame_HideNotify @0x6e5f4 stops the timer @0x6e624 and tails
        // SM_StopSound @0x8a434. A hide during the awaited owner paint stops
        // this frame too: no post-flush CheckPlayBGM @0x7ea9c, no post-frame
        // publish/overlay work may resume a suspended slice.
        if ((typeof gate !== 'undefined' && !gate.isCurrent(token)) || (typeof rop3AppHidden !== 'undefined' && rop3AppHidden)) return;
        try { rop3Host.audio.poll(); } catch { /* reducer */ }
        publishRoP3VmState();
        if (typeof rop3MissionPopSlice === 'function') rop3MissionPopSlice(); // MissionData_drawPop (one MainFrame_Render frame)
        if (!isCleanupFrame) rop3PaintWaitOverlays();
      } catch (error) {
        canvas.dataset.rop3HostError = String(error?.message ?? error);
      } finally {
        rop3SliceBusy = false;
      }
    }
    let rop3BannerRenderBusy = false; // [p3-G2] one banner repaint in flight at a time
    let rop3BannerPaintTail = null; // the in-flight banner repaint promise (timer flush tail)
    // [P3-S21-01] `admitted` is true only while a native timer delivery owns
    // this callback (MIDASKernelManager::timerLoop @0x9a7c0 dispatches strictly
    // when now + 10 > deadline, @0x9a810-@0x9a8f8). The op62 banner Render
    // belongs to timerCB @0x7ea68/@0x7ea6c, so it starts only then: a paint
    // started on a non-due rAF would run outside any tracked transaction and
    // wrongly hold the next due Process.
    function rop3PaintFrame(admitted = true) {
      if (!gate.isCurrent(token)) return;
      try {
        const go = rop3Host.gameover.status();
        if (go.mounted && go.running) {
          rop3Host.gameover.paint();
          if (typeof rop3PaintMissionPopupOverlay === 'function') rop3PaintMissionPopupOverlay();
          return;
        }
        const cr = rop3Host.credits.status();
        if (cr.mounted && cr.running) {
          rop3Host.credits.paint();
          if (typeof rop3PaintMissionPopupOverlay === 'function') rop3PaintMissionPopupOverlay();
          return;
        }
        if (rop3Mini) {
          paintRoP3MiniFrame();
          // typeof guard for the AST-extracted slice harnesses; the production
          // closure always owns the helper.
          if (typeof rop3MissionPopOverOwner === 'function') rop3MissionPopOverOwner();
          return;
        }
        if (!rop3GameStarted) {
          // MainFrame_Render @0x6e654 is one scheduled frame: owner Render
          // @0x6e66c, then the MissionData_drawPop tail @0x6e674 in the
          // slice after the awaited owner paint. Extra rAFs preserve the
          // completed pixels instead of re-laying the toast alone.
          if (typeof rop3PaintFrameDue !== 'undefined' && !rop3PaintFrameDue) return;
          rop3Host.title.paint();
          return;
        }
        // [p3-G2] hud-room-title-banner-missing: GameFrame_Render @0x51e00 runs
        // EVERY room frame while op62 parks the interpreter — Map_drawMap (a
        // fresh base, so the banner's blend-3 dim @0x4f9f8 never accumulates),
        // then the banner tail @0x51e40-54. The VM steps the [em+0x41c] state
        // byte (game.titleBannerStep) in its own tick; the repaint here is the
        // per-frame twin. paintRoP3HudBandFromLoop (inside rop3RenderRoomWith-
        // Band) draws dim + sprite + title for steps 0..20.
        if (Number.isInteger(rop3.session.game?.titleBannerStep) && rop3.session.game.titleBannerStep >= 0 && !rop3BannerRenderBusy && admitted === true) {
          rop3BannerRenderBusy = true;
          // [P3-S21-01] This repaint is the frame's GameFrame_Render tail
          // (@0x51e00-@0x51e54). Hand the promise back to the pump so the
          // timer transaction stays open until the banner paint finishes.
          const bannerPromise = rop3RenderRoomWithBand()
            .catch((error) => { canvas.dataset.rop3HostError = String(error?.message ?? error); })
            .finally(() => {
              rop3BannerRenderBusy = false;
              if (typeof rop3BannerPaintTail !== 'undefined') rop3BannerPaintTail = null;
            });
          if (typeof rop3BannerPaintTail !== 'undefined') rop3BannerPaintTail = bannerPromise;
          return bannerPromise;
        }
      } catch (error) {
        canvas.dataset.rop3HostError = String(error?.message ?? error);
      }
    }
    function rop3Pump(ts) {
      if (typeof rop3PumpRaf !== 'undefined') rop3PumpRaf = 0;
      if (!gate.isCurrent(token)) return;
      // CSV_getByte @0x6a6e0 does not return into timerCB. Do not arm another frame.
      if (typeof rop3NativeFaulted !== 'undefined' && rop3NativeFaulted) return;
      if (rop3AppHidden) {
        // No frame slices while hidden; stop scheduling rAF (BUG-20) until
        // rop3OnAppShow restarts the loop. The installed notify pair determines
        // which wall clocks keep the gap (credited by rop3OnAppShow): GameFrame
        // @0x50180 pauses room/playtime; the event/menu SM pair @0x6e568 does
        // not. Neither pair resets minigame ctx or particle wall anchors.
        return;
      }
      if (typeof rop3ResumePending !== 'undefined') rop3ResumePending = false;
      // The callback's Process/Render promise. Callers that sample a finished
      // timer frame (the notice arrow) await this; requestAnimationFrame ignores it.
      let frameDone;
      // timerCB @0x7ea48 is ONE serialized callback: Process @0x7ea68,
      // Render @0x7ea6c, flush @0x7ea98, audio polls @0x7ea9c/@0x7eaa0, and
      // only then MyTimer_setTimerAfterPaint @0x7eaac. A poll that arrives
      // while that whole frame is still painting must not start a second
      // Process/Render or re-arm the timer. The latch lives on the session so
      // the extracted pump carries no extra free binding.
      const inFlight = typeof rop3 !== 'undefined' && rop3 !== null ? rop3.session : null;
      if (inFlight && (inFlight._hostFrameInFlight === true || inFlight._hostFrameBusy === true || inFlight._hostCallbackPending === true || inFlight._hostMenuOpenPending === true)) {
        if (!rop3AppHidden && gate.isCurrent(token)) {
          const nextRaf = requestAnimationFrame(rop3Pump);
          if (typeof rop3PumpRaf !== 'undefined') rop3PumpRaf = nextRaf || 0;
        }
        return frameDone;
      }
      try {
        // Frame cadence keeps the monotonic rAF timestamp; the clock slices
        // and the one-shot timer deadline use the native integer wall sample
        // (MC_knlCurrentTime @0x9a78c = ftime). Hidden gaps are re-anchored in
        // rop3OnAppShow and never enter these deltas.
        const rafNow = Number.isFinite(ts) ? ts : (typeof rop3MonotonicNow === 'function' ? rop3MonotonicNow() : Date.now());
        const rawDt = rop3PumpLastTs ? Math.max(rafNow - rop3PumpLastTs, 0) : 0;
        rop3PumpLastTs = rafNow;
        if (typeof rop3PumpPerfLastMs === 'number') {
          rop3PumpPerfLastMs = Number.isFinite(ts) ? ts : (typeof rop3MonotonicNow === 'function' ? rop3MonotonicNow() : rafNow);
        }
        // Production samples MC_knlCurrentTime (Date.now). The committed host
        // harness executes this function with only the original bindings; it
        // keeps the base rAF-delta feed when the wall clock is absent.
        const hasWall = typeof rop3WallNow === 'function';
        const wallNow = hasWall ? rop3WallNow() : Math.trunc(rafNow);
        // [S18-02] MIDASKernelManager::timerLoop @0x9a7c0 runs on the same
        // signed wall clock as MyTimer; rAF only polls it.
        const now = hasWall ? wallNow : rafNow;
        const prevWall = typeof rop3PumpWallLastMs === 'number' ? rop3PumpWallLastMs : 0;
        let roomRawDt = rawDt;
        if (typeof rop3ShowRoomAnchorMs !== 'undefined' && rop3ShowRoomAnchorMs !== null) {
          roomRawDt = rafNow - rop3ShowRoomAnchorMs;
          rop3ShowRoomAnchorMs = null;
        }
        // Signed: a backward wall correction lengthens the native remainder.
        const wallDt = (function _clampWallDt() { const _e = hasWall ? (prevWall ? wallNow - prevWall : 0) : roomRawDt; if (typeof clampRoP3ClockDelta !== 'function') return _e; return clampRoP3ClockDelta(_e, typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null); })();
        if (typeof rop3PumpWallLastMs === 'number') rop3PumpWallLastMs = wallNow;
        // MiniGame_TimerSet/TimerPause @0x79180/@0x790f8 read MC_knlCurrentTime
        // (real milliseconds), not frames: the minigame clock accrues the real
        // elapsed time. The hidden interval is added by rop3OnAppShow: the
        // native MiniGame_SetElementFunc installs GameFrame_HideNotify/
        // ShowNotify (GOT +0x768/+0x8dc), which never pause the ctx clock.
        // The minigame ctx clock is its own wall pump: it never takes the room
        // ShowNotify anchor (TimerPause(0) @0x50114 restamps the ROOM start), so
        // without a host wall clock it keeps the rAF delta.
        const miniDt = hasWall ? wallDt : rawDt;
        if (rop3Mini && rop3Mini.loading !== true) rop3Mini.wallPendingMs = (rop3Mini.wallPendingMs ?? 0) + miniDt;
        // GameFrame_TimerPause/TimerOn/drawTimer (@0x500dc/@0x501a8/@0x5129c)
        // read MC_knlCurrentTime too: the room-idle chapter/R clocks accrue the
        // real elapsed ms of the slices they run in.
        rop3RoomWallPendingMs = (rop3RoomWallPendingMs ?? (typeof rop3RoomWallFracMs === 'number' ? rop3RoomWallFracMs : 0)) + wallDt;
        rop3PlayWallPendingMs = (typeof rop3PlayWallPendingMs === 'number' ? rop3PlayWallPendingMs : 0) + wallDt;
        // [P3-S21-12] MIDASKernelManager::timerLoop @0x9a7c0: one live one-shot
        // deadline. For a future deadline the kernel compares now + 10 ms
        // (slack `mov r0,#0xa` @0x9a7d4, `adds` @0x9a810-@0x9a81c) against it
        // and dispatches only when now+10 > deadline STRICTLY (@0x9a8f4-
        // @0x9a8f8). Both sides are MC_knlCurrentTime (@0x9a7e4): ftime's
        // CLOCK_REALTIME value, not a monotonic tick.
        // ORIGINAL-BUG P3-S18-R2-02: the original's frame deadline follows the non-monotonic wall clock, so an OS clock rollback stalls frame delivery until the wall clock catches up.
        const pumpState = rop3.session;
        if (!(pumpState._hostPumpDeadline > 0)) pumpState._hostPumpDeadline = now + 10;
        const mainFrameDue = (now + 10) > pumpState._hostPumpDeadline;
        // [P3-S21-01] timerCB @0x7ea48 does not return until Process, Render, flush and the
        // post-flush poll have finished, so a second kernel poll cannot start
        // another delivery while that callback (banner included) is still inside an await.
        const callbackPending = pumpState._hostCallbackPending === true
          || pumpState._hostFrameBusy === true
          || (typeof rop3SliceBusy !== 'undefined' && rop3SliceBusy)
          || (typeof rop3BannerRenderBusy !== 'undefined' && rop3BannerRenderBusy === true);
        if (mainFrameDue && !callbackPending) {
          // [P3-P3R2J-INT-01] QuitGame_KeyPressed only installs the load word:
          // Yes releases BGM @0x5942c, puts 5 in r0 @0x59430 and tail-branches
          // to LoadFrame_setLoadWhat @0x59438 -> @0x6d750 (str r0,[@loadWhat]
          // @0x6d764). The word is consumed only by LoadFrame_Process @0x6d8cc,
          // which clears it @0x6d934 and tail-calls LoadFrame_Finalize @0x6d944
          // (MainMenu_OnMsgOpen @0x6d85c). Process runs from MainFrame_Process
          // @0x6e510 [pc] inside timerCB @0x7ea68, i.e. only in an admitted
          // timer callback; a callback still awaiting its Render/paint must not
          // finalize the loader or mount MainMenu early.
          if (((typeof rop3PendingLoadWhat5 !== 'undefined' && rop3PendingLoadWhat5)
            || (typeof rop3Host !== 'undefined' && rop3Host?.pendingLoadWhat5))
            && (typeof rop3GameStarted === 'undefined' || !rop3GameStarted)) {
            if (typeof rop3PendingLoadWhat5 !== 'undefined') rop3PendingLoadWhat5 = false;
            if (typeof rop3Host !== 'undefined' && rop3Host) rop3Host.pendingLoadWhat5 = false;
            if (typeof rop3ReturnToMainMenu === 'function') rop3ReturnToMainMenu('lw5:quit');
          }
          const frameStart = now;
          // [S07-R2-03] Native timerCB @0x7ea64 stamps MC_knlCurrentTime at frame start,
          // and MyTimer_setTimerAfterPaint @0x7e954 samples MC_knlCurrentTime at completion
          // to compute elapsed = completion - start. Sample an explicit completion clock
          // paired with the frame start so elapsed measures the callback's real duration
          // without confusing clock domains.
          const sampleCompletionClock = () => {
            if (typeof rop3MonotonicNow === 'function') {
              try { return rop3MonotonicNow(); } catch { /* fallback */ }
            }
            if (typeof performance !== 'undefined' && typeof performance?.now === 'function') {
              try { return performance.now(); } catch { /* fallback */ }
            }
            return Date.now();
          };
          const completionStart = typeof rop3WallNow === 'function' ? frameStart : sampleCompletionClock();
          // timerCB @0x7ea68/0x7ea6c: one Process/Render per delivery. Publish
          // its id before either the slice or the banner starts painting.
          pumpState._hostFrameSeq = (pumpState._hostFrameSeq ?? 0) + 1;
          // GameFrame_PlaytimeStart/Pause @0x4fd30/@0x4fc94 read MC_knlCurrentTime:
          // the play clock accrues the slice's real whole ms (fraction carries).
          let playPend = typeof rop3PlayWallPendingMs === 'number' ? rop3PlayWallPendingMs : rop3FramePeriodMs;
          // GameFrame_PlaytimeStart @0x4fd30 / PlaytimePause @0x4fcc4 fold the
          // load once. That remainder is still in this pending wall delta.
          if (typeof rop3PlayWallCreditMs === 'number' && rop3PlayWallCreditMs > 0 && playPend > 0) {
            const credited = Math.min(rop3PlayWallCreditMs, playPend);
            rop3PlayWallCreditMs -= credited;
            playPend -= credited;
          }
          const playMs = Math.floor(playPend); rop3PlayWallPendingMs = playPend - playMs;
          rop3PlaytimeSlice(playMs); // before the QuickSave write below (fold first)
          // MC_knlCurrentTime for the menu Renders' Map_drawMap(0): the same
          // unconsumed slice interval rop3GameSlice will take (a menu owns the
          // frame, so that slice takes no tick of its own).
          const menuPend = typeof rop3RoomWallPendingMs === 'number' && Number.isFinite(rop3RoomWallPendingMs) ? rop3RoomWallPendingMs : null;
          const menuSliceMs = menuPend === null ? rop3FramePeriodMs : Math.floor(menuPend);
          // [S15-07 / S08-04] SysMenu_Render @0x5700c: SysMenu_ProcessSave @0x531e8 runs BEFORE paint
          // (only once the SysMenu sheet has settled to paper 0x0d @0x5702c).
          // SysMenu_Render only runs while the sys MenuFrame owns the frame; the CLR
          // tail (SysMenu_KeyPressed @0x59760) closes the leaf and leaves the notice
          // parked off-screen, so a deferred notice stops being driven here.
          const sysPaperMoving = Boolean(typeof rop3Shell !== 'undefined'
            && rop3Shell.leaf?.kind === 'sys' && !rop3Shell.leaf.subLeaf
            && (rop3Shell.menu?.paper?.paperMot ?? rop3Shell.leaf?.paper?.paperMot) !== undefined
            && (rop3Shell.menu?.paper?.paperMot ?? rop3Shell.leaf?.paper?.paperMot) !== 0x0d);
          // [S08-V01-HELP-OWNER] SysMenu_ProcessSave @0x531e8 runs only from
          // SysMenu_Render @0x5703c, i.e. while the System list owns the frame.
          // Once Help/Quit is installed the save word freezes (a busy save
          // stays at step 3 with zero writes) until the list owns again.
          // The consume below is already list-gated (isSysLeaf needs no
          // subLeaf), so gating canAdvanceSave stops both legs.
          const sysSubLeafOwnsFrame = Boolean(typeof rop3Shell !== 'undefined'
            && rop3Shell?.leaf?.kind === 'sys' && rop3Shell.leaf.subLeaf);
          // SysMenu_Render @0x5703c is the only caller of SysMenu_ProcessSave @0x531e8,
          // and only while this sheet owns the frame. A manual notice (state 0)
          // therefore stops once the player leaves SysMenu. A scripted notice
          // (state 1, QuickSave_Render) keeps the old driver. A missing status
          // is not treated as manual: extracted pumps have no status().
          const savePopup = rop3Host.saves?.quickSavePopup;
          let manualSave = false;
          if (savePopup && typeof rop3Host.saves.status === 'function') {
            let reported = null;
            try { reported = rop3Host.saves.status(); } catch { reported = null; }
            manualSave = reported?.quickSaveState === 0;
          }
          const sysOwnsFrame = typeof rop3Shell !== 'undefined'
            && rop3Shell.leaf?.kind === 'sys' && !rop3Shell.leaf.subLeaf;
          // A manual notice is driven only while a shell element (the System
          // sheet, a pre-game title leaf, or the in-game menu) owns the frame.
          // A bare extracted host has no shell bindings at all; there the save
          // machine is driven directly by the harness (SB-03).
          const shellElement = Boolean(typeof rop3Shell !== 'undefined'
            && (rop3Shell.menu || rop3Shell.leaf || rop3Shell.titleLeaf));
          const canAdvanceSave = Boolean(savePopup &&
            savePopup.deferred !== true && !sysPaperMoving && !sysSubLeafOwnsFrame
            && (!manualSave || sysOwnsFrame || !shellElement));
          if (canAdvanceSave) {
            try { rop3Host.saves.advanceSave(); } catch (error) {
              canvas.dataset.rop3SaveError = String(error?.message ?? error);
            }
          }
            rop3GameMenuSlice(); // GameMenu_drawDefaultBg (in-game menu frame)
            // [S15-07 / S08-V01] SysMenu_Render @0x5700c: SysMenu_checkTouchPoint @0x55cf8 consumes touch AFTER paint.
            const isSysLeaf = Boolean(typeof rop3Shell !== 'undefined'
              && rop3Shell?.leaf?.kind === 'sys' && !rop3Shell.leaf.subLeaf && !sysPaperMoving);
            // S15-01: a retained manual tap is the -5 SysMenu_checkTouchPoint
            // @0x55cf8 consumes in SysMenu_Render @0x5700c; once another
            // GameMenu tab owns the frame, CharMenu_Render @0x33f34 /
            // KeywordMenu_Render / GameMenu own the input and SysMenu never
            // runs, so the parked save word must not consume their touch.
            if (canAdvanceSave || (rop3Host.saves?.pendingTouch && isSysLeaf)) {
              try {
                const res = rop3Host.saves.consumePendingTouch();
                if (res?.closed === true) publishRoP3VmState();
              } catch (error) {
                canvas.dataset.rop3SaveError = String(error?.message ?? error);
              }
            }
            rop3QuickMenuSlice(menuSliceMs); // QuickMenu_Render (HUD '3' item bag)
            rop3NotebookSlice(menuSliceMs); // MissionMenu_Render / MiniMap_Render (HUD 7 / 9)
            rop3QuickSaveBandSlice(); // QuickSave_Render @0x532c8 (in-room overlay)
            // [P3-S21-01 / S21-02 / S18-01 / S04-01] timerCB @0x7ea48 runs one whole
            // Process/Render/flush/audio transaction (with MissionData_drawPop @0x6e674
            // running inside rop3GameSlice after the awaited owner Render) before
            // tail-calling MyTimer_setTimerAfterPaint @0x7eaac.
            const completeFrame = () => {
              if (typeof rop3SyncElementFrameRate === 'function') rop3SyncElementFrameRate();
              const finishNow = typeof rop3WallNow === 'function'
                ? rop3WallNow()
                : frameStart + Math.max(sampleCompletionClock() - completionStart, 0);
              const elapsed = (() => (typeof clampRoP3ClockDelta === 'function' ? clampRoP3ClockDelta(finishNow - frameStart, typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null) : (finishNow - frameStart)))();
              const armNow = typeof rop3WallNow === 'function' ? rop3WallNow() : finishNow;
              pumpState._hostPumpDeadline = armNow + Math.max(10, rop3FramePeriodMs - elapsed);
            };
            let sliceResult;
            try {
              sliceResult = rop3GameSlice(); // void rop3GameSlice(); / await rop3GameSlice();
            } catch (error) {
              canvas.dataset.rop3HostError = String(error?.message ?? error);
            }
            const slicePending = Boolean(sliceResult && typeof sliceResult.then === 'function'
              && (typeof rop3SliceBusy === 'undefined' || rop3SliceBusy));
            const ownerTail = (typeof rop3MissionPopOwnerPaints === 'number' && rop3MissionPopOwnerPaints > 0
              && typeof rop3ActivePaintTail !== 'undefined' && rop3ActivePaintTail) ? rop3ActivePaintTail : null;
            if (!slicePending && !ownerTail) {
              if (typeof rop3PaintFrameDue !== 'undefined') rop3PaintFrameDue = true;
              let framePaint;
              try { framePaint = rop3PaintFrame(true); } catch (error) {
                canvas.dataset.rop3HostError = String(error?.message ?? error);
              }
              const bannerTail = (framePaint && typeof framePaint.then === 'function')
                ? framePaint
                : (typeof rop3BannerPaintTail !== 'undefined' ? rop3BannerPaintTail : null);
              if (bannerTail && typeof bannerTail.then === 'function') {
                pumpState._hostFrameBusy = true;
                pumpState._hostFrameInFlight = true;
                pumpState._hostCallbackPending = true;
                canvas.dataset.rop3FrameBusy = '1';
                frameDone = Promise.resolve(bannerTail).then(() => {}, (error) => {
                  canvas.dataset.rop3HostError = String(error?.message ?? error);
                }).finally(() => {
                  pumpState._hostFrameBusy = false;
                  pumpState._hostFrameInFlight = false;
                  pumpState._hostCallbackPending = false;
                  canvas.dataset.rop3FrameBusy = '0';
                  completeFrame();
                });
              } else {
                canvas.dataset.rop3FrameBusy = '0';
                completeFrame();
                frameDone = Promise.resolve();
              }
            } else {
              pumpState._hostFrameBusy = true;
              pumpState._hostFrameInFlight = true;
              pumpState._hostCallbackPending = true;
              canvas.dataset.rop3FrameBusy = '1';
              frameDone = (async () => {
                try {
                  if (slicePending) {
                    try { await sliceResult; } catch (error) {
                      canvas.dataset.rop3HostError = String(error?.message ?? error);
                    }
                  }
                  if (typeof rop3PaintFrameDue !== 'undefined') rop3PaintFrameDue = true;
                  let framePaint;
                  try { framePaint = rop3PaintFrame(true); } catch (error) {
                    canvas.dataset.rop3HostError = String(error?.message ?? error);
                  }
                  const bannerTail = (framePaint && typeof framePaint.then === 'function')
                    ? framePaint
                    : (typeof rop3BannerPaintTail !== 'undefined' ? rop3BannerPaintTail : null);
                  if (bannerTail && typeof bannerTail.then === 'function') {
                    try { await bannerTail; } catch (error) {
                      canvas.dataset.rop3HostError = String(error?.message ?? error);
                    }
                  }
                  if (ownerTail && typeof ownerTail.then === 'function') {
                    try { await ownerTail; } catch { /* paint tail reports itself */ }
                  }
                  if (typeof rop3MissionPopOwnerPaints === 'number' && rop3MissionPopOwnerPaints > 0
                    && typeof rop3ActivePaintTail !== 'undefined' && rop3ActivePaintTail) {
                    try { await rop3ActivePaintTail; } catch { /* paint tail reports itself */ }
                  }
                } finally {
                  pumpState._hostFrameBusy = false;
                  pumpState._hostFrameInFlight = false;
                  pumpState._hostCallbackPending = false;
                  canvas.dataset.rop3FrameBusy = '0';
                  completeFrame();
                }
              })();
            }
          } else {
            if (typeof rop3PaintFrameDue !== 'undefined') rop3PaintFrameDue = false;
            rop3PaintFrame(false);
          }
      } catch (error) {
        canvas.dataset.rop3HostError = String(error?.message ?? error);
      }
      if (!rop3AppHidden && gate.isCurrent(token) && !(typeof rop3NativeFaulted !== 'undefined' && rop3NativeFaulted)) {
        const nextRaf = requestAnimationFrame(rop3Pump);
        if (typeof rop3PumpRaf !== 'undefined') rop3PumpRaf = nextRaf || 0;
      }
      return frameDone;
    }

    // ================= RO P3 WORLD INPUT (cursor3 pipeline) =================
    // The RoP3 equivalent of RoP2's canvas world tap: an idle-room pointerdown
    // at a logical (240x400) point, outside every owning surface (HUD band,
    // menu, select, popup, gameover, credits, minigame, title), resolves
    // through resolveRoP3WorldInput() — GameFrame_checkTouchPoint world stage +
    // Cursor_moveX/Y + checkMapEdge (gate-first, priority LEFT->RIGHT->UP->DOWN)
    // + checkObject (priority edge -> door kind2 -> sprite-object kind3 ->
    // zone kind4, miss -999) — and the host dispatches the verb the verdict
    // names: hotspot -> session.dispatchEvent(trigger 2, eventId)
    // (EventMgr_OnEventMsgOkKey @0x4beb8), edge -> session.moveEdge(dir+1)
    // (EventMgr_onMsgMoveEdge @0x4be64 trigger 255, slot-direct _eventManager
    // [0x418+dir]). A verb the VM does not expose THROWS the greppable
    // `rop3 world input MISSING` from cursor3.js — the host never invents one.
    //
    // The host owns the cursor + camera the pure functions thread through
    // (native Cursor bank + Map camera). The screen<->world window is pinned
    // to the Map_initVar camera the renderer actually paints with
    // (boot.roomOrigin draws at showX-camX/showY-camY and the frozen renderer
    // has no host-camera scroll), so hits stay consistent with the pixels.
    //
    // The kind-3 sprite-object hit list is the ONE thing the VM does not
    // expose: it is derived from the live room model — every placed
    // `sno/SPR_NO_%02d` record's collision[action 0] box (+230 in a second-set room, P3-C09) (the Objects_loadObject
    // loader default; Objects_getEvtObjCol @0x83800 kind 3 reads the current
    // action) translated by the record x/y, with the shared-object banks
    // (Objects_moveXY op31 kind3 -> game.objPos, Objects_setShow op43 kind3 ->
    // game.objShow) applied. A record with no collision box (0x7FFF sentinel /
    // zero size) keeps a zero-size rect and can never pass the inclusive
    // overlap test — never widened to make a tap land.
    // [rop3-host-r4]
    let rop3WorldNav = null; // {mapId, view, cursor, camera}
    let rop3WorldObjCache = null; // {key, list}
    const rop3SpriteDefCache = new BoundedAssetCache({ maxBytes: 4 * 1024 * 1024 }); // sno def name -> parsed record|null
    // A tap-dispatched chunk that PARKS on a player-owned wait (dialogue/
    // select/popup) has not finished: its op journal is incomplete at the
    // dispatch instant. Keep the open chunk here; the pump re-publishes
    // rop3WorldDispatch (completed:true, full effects) once the VM drains it.
    let rop3WorldPendingDispatch = null;

    function rop3WorldCameraState() {
      // Map_getCameraState @0x7254c == 0 counterpart: a scripted camera move
      // owns movement while active; completed descriptors never block.
      return rop3CameraState(rop3.session);
    }

    // [rop3-host-r4]
    function rop3WorldObjects() {
      const mapId = rop3.session.mapId;
      const g = rop3.session.game;
      const key = `${mapId}:${JSON.stringify(g.spriteMotions ?? {})}`;
      if (rop3WorldObjCache && rop3WorldObjCache.key === key) return rop3WorldObjCache.list;
      const scene = rop3.pack3.scenario.byScene.get(mapId);
      const raw = rop3.pack3.spritesJson?.sprites ?? [];
      const list = [];
      for (const [i, placed] of (scene?.sprites ?? []).entries()) {
        const definition = rop3RoomSpritePair(placed.resourceId, scene?.roomId).definition; // [P3-C09] +230 in a second-set room (descriptor id @0x848b8)
        let rec = rop3SpriteDefCache.get(definition);
        if (rec === undefined) {
          const entry = raw.find((item) => item.name === definition && item.payloadHex);
          try {
            rec = entry
              ? parseSpriteRecord3(Uint8Array.from(String(entry.payloadHex).match(/../g) ?? [], (h) => Number.parseInt(h, 16)), entry.name)
              : null;
          } catch { rec = null; }
          rop3SpriteDefCache.set(definition, rec);
        }
        // Objects_getEvtObjCol @0x83800 kind 3: collision[record+0x17], the
        // action Objects_setMotion @0x836ec kind 3 wrote (session reader).
        const col = spriteCollisionRectRoP3(rec?.collision, rop3.session.spriteMotion(i));
        const moved = g.objPos?.[`3:${i}`];
        const shown = g.objShow?.[`3:${i}`];
        list.push({
          x: Number.isInteger(moved?.x) ? moved.x : placed.x,
          y: Number.isInteger(moved?.y) ? moved.y : placed.y,
          eventId: placed.eventId ?? null,
          enabled: shown !== false,
          rect: col && col.w > 0 && col.h > 0
            ? { x: col.x, y: col.y, w: col.w, h: col.h }
            : { x: 0, y: 0, w: 0, h: 0 },
        });
      }
      rop3WorldObjCache = { key, list };
      return list;
    }

    /** Publish the +0x41c banner/camera gate state for a refused tap. */
    function rop3PublishWorldGate(reason, { accepted = false } = {}) {
      const g = rop3.session.game;
      canvas.dataset.rop3WorldGate = JSON.stringify({
        accepted,
        reason: accepted ? null : reason,
        titleBannerStep: g.titleBannerStep ?? -1, // signed: -1 open, 0..24 banner
        cameraState: rop3WorldCameraState(),
        wait: rop3.session.wait ?? null,
      });
    }

    /** S08-07 SM_Vibrator @0x8a8b8: read the live vibrate gate (option cell 9,
     *  written by SM_SetVibrator @0x8a048) and forward the duration to the
     *  device. world3's Map_SetEffShake asks for 500 ms (@0x747e0). */
    function rop3WorldVibrate(ms) {
      let on = 0;
      try { on = rop3OptionCells()[9]; } catch { on = 0; }
      if (!on || !(on & 0xff)) return;
      try { globalThis.navigator?.vibrate?.(ms); } catch { /* no vibrator */ }
    }
    function rop3ResetWorldNav() {
      const session = rop3.session;
      const scene = rop3.pack3.scenario.byScene.get(session.mapId);
      const dims = scene ? rop3.pack3.imageDimensions.get(scene.imageId) : null;
      rop3WorldObjCache = null;
      if (!scene || !dims) {
        rop3WorldNav = null;
        canvas.dataset.rop3WorldCursor = '';
        return;
      }
      const view = rop3MapViewRect(dims.w, dims.h); // Map_initVar @0x71600
      // [rop3-parity-room] the live cursor/camera ARE the VM's native blocks
      // (session.world3); the host supplies the kind-3 hit list and the clock.
      session.world3Hooks = {
        ...(session.world3Hooks ?? {}),
        norObjects: () => rop3WorldObjects(),
        now: () => rop3WallNow(),
        vibrate: typeof rop3WorldVibrate === 'function' ? rop3WorldVibrate : undefined, // SM_Vibrator @0x8a8b8
        // [rop3-parity-title-menu] the Graphics page cells' native readers:
        // Map_drawFgi @0x73750 / Map_drawMap @0x758c0 (cell 3), Map_drawBgi
        // @0x72da0 (cell 4), Objects_drawObject @0x83b0c (cell 3, _cTObj) and
        // @0x83e20 (cell 5, _cParObj).
        drawOptions: () => {
          const c = rop3OptionCells();
          return { fgiOption: c[3], bgiOption: c[4], topObjects: c[3], parObjects: c[5], miscFx: c[5] };
        },
        // Cursor_initValue @0x372d8 reads GameData_getCashSwitch(0) — the RAM
        // cash bank MainFrame_Initialize loads @0x6e704 / the purchase updates.
        cashSwitch: () => {
          try { return rop3Host.saves.loadCashData()?.cash?.[0] ?? 0; } catch { return 0; }
        },
        // GameFrame_KeyProc @0x50f3c non-direction table arms (executed by the
        // VM frame processor after the latch/gate checks).
        keyArm: (key) => rop3Session.hudKeyArm(key),
        // GameFrame_checkTouchPoint @0x4f808 classifies the PENDING point
        // against the element's T_D_IG page 0 when GameFrame_Process consumes
        // it (@0x51e94) — never on the host tap event. The VM reads the live
        // decoded bank through this seam.
        hudTouch: () => rop3TouchLayouts?.['td/T_D_IG'] ?? null,
        isMenuOpen: () => rop3Shell.leaf !== null || rop3Shell.menu !== null,
      };
      rop3WorldNav = { mapId: session.mapId, view, get cursor() { return rop3World3Cursor(); }, get camera() { const v = ROP3W.rop3WorldView(rop3.session.world3); return { x: v.camX, y: v.camY }; } };
      rop3PublishIdleNav(rop3WorldNav);
    }

    /** The legacy cursor shape (cursor3 readers) over the VM's cursor block. */
    function rop3World3Cursor() {
      const v = ROP3W.rop3WorldView(rop3.session.world3);
      return { ...v.cursor, type: v.cursor.type, itemId: v.cursor.item, itemSlot: v.cursor.slot, edgeDir: v.cursor.edgeDir };
    }

    /** One idle-world canvas tap through the cursor3 pipeline. Returns the
     *  verdict label published into dataset.rop3SoftkeyTap. */
    // [rop3-host-r4]
    async function handleRoP3WorldTap(lx, ly) {
      const session = rop3.session;
      const d = canvas.dataset;
      // EventMgr busy byte: a tap during ANY wait is an inert consume, never
      // a world resolve (resolveRoP3WorldInput already gates this too).
      if (session.wait !== null) {
        d.rop3WorldTap = JSON.stringify({ x: lx, y: ly, type: 'consume-gated', reason: 'busy', mapId: session.mapId });
        d.rop3WorldVerb = 'refused:busy';
        return 'world:consume-gated:busy';
      }
      if (!rop3WorldNav || rop3WorldNav.mapId !== session.mapId) rop3ResetWorldNav();
      const nav = rop3WorldNav;
      if (!nav) {
        d.rop3WorldTap = JSON.stringify({ x: lx, y: ly, type: 'no-geometry', mapId: session.mapId });
        d.rop3WorldVerb = 'none:no-geometry';
        return 'world:no-geometry';
      }
      // MainFrame_setTouchPoint @0x6e0f4 queues ONE pending point; the next
      // GameFrame_Process consumes it (@0x51e94 -> @0x4f808). A second down
      // before that frame replaces it only when the pending X is exactly 0.
      if ((session.funcQueue?.length ?? 0) > 0) {
        d.rop3WorldTap = JSON.stringify({ x: lx, y: ly, type: 'consume-gated', reason: 'event', mapId: session.mapId });
        d.rop3WorldVerb = 'refused:event';
        return 'world:consume-gated:event';
      }
      const res = session.world3Touch(lx, ly);
      rop3PublishIdleNav(nav);
      const act = session._world3PendingAct ?? -1;
      if (act !== -1) {
        d.rop3HudTap = `${lx},${ly}`;
        const key = ROP3_HUD_ACT_TO_KEY[act];
        if (key !== undefined) {
          d.rop3HudKey = String(key);
          d.rop3MenuKey = res?.queued === false
            ? `hud:0x${(key >>> 0).toString(16)}:pending-touch`
            : `hud:0x${(key >>> 0).toString(16)}:queued`;
          return `hud:key:${key}`;
        }
        return 'hud:inert-act';
      }
      if (!res.queued) {
        d.rop3WorldTap = JSON.stringify({ x: lx, y: ly, type: 'consume-gated', reason: 'pending-touch', mapId: session.mapId });
        d.rop3WorldVerb = 'refused:pending-touch';
        return 'world:consume-gated:pending-touch';
      }
      d.rop3WorldTap = JSON.stringify({ x: lx, y: ly, type: 'queued', mapId: session.mapId });
      d.rop3WorldVerb = 'queued';
      return 'world:queued';
    }

    /** Publish the consumed world point's verdict (the tap itself only queues
     *  it; GameFrame_Process runs Cursor_forTouchMoveY/X and the -5 latch). */
    let rop3WorldTouchSeen = 0;
    function rop3PublishWorldTouchResult() {
      const session = rop3.session;
      const t = session.world3LastTouch;
      if (!t || t.seq === rop3WorldTouchSeen) return;
      rop3WorldTouchSeen = t.seq;
      if (t.hudKey !== undefined) {
        // A HUD page-0 zone consumed by GameFrame_checkTouchPoint @0x4f808:
        // MainFrame_KeyPressed ran at Process time, so publish the key then.
        canvas.dataset.rop3HudVmKey = String(t.hudKey);
        return;
      }
      if (!rop3WorldNav || rop3WorldNav.mapId !== session.mapId) rop3ResetWorldNav();
      const nav = rop3WorldNav;
      if (!nav) return;
      const v = ROP3W.rop3WorldView(session.world3);
      const d = canvas.dataset;
      const edgeDir = v.cursor.edgeDir;
      const world = rop3WorldInputData();
      const hover = hitTestRoP3({ x: v.cursor.x, y: v.cursor.y }, {
        doors: world.doors, objects: world.objects, zones: world.zones, edgeDir,
      });
      let type = 'move';
      let eventId = null;
      if (edgeDir !== ROP3_EDGE_NONE) {
        type = 'edge';
        const raw = world.edgeMap?.[edgeDir];
        eventId = Number.isInteger(raw) ? raw & 0xff : -1;
      } else if (v.cursor.eventId !== -999 && hover.latched) {
        type = 'hotspot';
        eventId = v.cursor.eventId & 0xff; // Cursor_doingOkKey `ldrb` @0x35da8
      }
      const kind = type === 'edge' ? 'edge' : (hover.kind ?? null);
      d.rop3WorldTap = JSON.stringify({
        x: t.x, y: t.y, type, kind, eventId, mapId: nav.mapId,
        cursorX: v.cursor.x, cursorY: v.cursor.y, camX: v.camX, camY: v.camY,
        dir: type === 'edge' ? edgeDir : null, edge: type === 'edge' ? edgeDir + 1 : null,
        trigger: type === 'edge' ? ROP3_TRIGGER_ENTRY : type === 'hotspot' ? ROP3_TRIGGER_OK : null,
      });
      d.rop3WorldVerb = type === 'move' ? 'cursor-move' : 'ok-press';
      if (typeof rop3PublishWorldGate === 'function') rop3PublishWorldGate(null, { accepted: true });
      rop3PublishIdleNav(nav);
    }

    /** Publish the event a drawn OK press / edge dispatched (the VM records
     *  it in world3LastDispatch on the frame it ran), and arm the completion
     *  journal. Called by the pump after every VM frame. */
    let rop3World3SeenSeq = 0;
    function rop3PublishWorld3Dispatch() {
      const session = rop3.session;
      const p = session.world3LastDispatch;
      if (!p || p.seq === rop3World3SeenSeq) return;
      rop3World3SeenSeq = p.seq;
      const d = canvas.dataset;
      d.rop3WorldVerb = p.verb;
      d.rop3WorldDispatch = JSON.stringify({
        verb: p.verb, kind: p.kind === 'edge' ? 'edge' : null, trigger: p.trigger, eventId: p.eventId,
        dispatched: p.dispatched === true, mapBefore: p.mapBefore, mapAfter: session.mapId,
        waitAfter: session.wait ?? null,
        effects: session.effects.slice(p.effectsBefore).map((e) => e.type).slice(0, 24),
      });
      rop3WorldPendingDispatch = (p.dispatched === true && session.mapId === p.mapBefore
        && (session.wait !== null || (session.funcQueue?.length ?? 0) > 0))
        ? { verbLabel: p.verb, kind: p.kind === 'edge' ? 'edge' : null, trigger: p.trigger, eventId: p.eventId, mapBefore: p.mapBefore, effectsBefore: p.effectsBefore }
        : null;
    }

    // ===================== [p3-G3] wait + room keyboard legs =================
    // GameFrame_KeyProc @0x50ed8 (room) and EventMgr_KeyPressed @0x4964c
    // (text waits) are the ORIGINAL key owners; the port's keydown had no
    // leg reaching either. These helpers run the SAME pure verbs the tap
    // pipeline already uses, under the SAME acceptance gate.

    /** GameFrame_KeyProc @0x50ef0-@0x50f2c: key latched (port: always, the
     *  host delivers live keys), Map_getCameraState()==0, _eventManager+0x41c
     *  bit 7 open (banner), Cursor_getCursorMot()!=1 — the same
     *  worldInputEnabledRoP3 gate resolveRoP3WorldInput enforces for taps. */
    function rop3RoomKeyGateOpen() {
      if (!rop3GameStarted) return false;
      const g = rop3.session.game;
      return worldInputEnabledRoP3({
        bannerStep: g.titleBannerStep ?? -1,
        cameraState: rop3WorldCameraState(),
        keyLatched: true,
        cursorMot: (rop3WorldNav && rop3WorldNav.cursor) ? (rop3WorldNav.cursor.mot ?? 0) : 0,
      });
    }

    /** The live hit world the cursor verbs walk against — the same inputs
     *  resolveRoP3WorldInput packs (doors/zones/edgeMap from the VM run,
     *  kind-3 sprite objects from the derived list). */
    function rop3WorldInputData() {
      const g = rop3.session.game;
      return {
        doors: g.doors ?? [],
        objects: rop3WorldObjects(),
        zones: g.zones ?? [],
        edgeMap: g.edgeMap ?? [],
      };
    }

    function rop3PublishIdleNav(nav) {
      const v = ROP3W.rop3WorldView(rop3.session.world3);
      canvas.dataset.rop3WorldCursor = JSON.stringify({
        mapId: nav.mapId,
        cursorX: v.cursor.x, cursorY: v.cursor.y,
        camX: v.camX, camY: v.camY,
        showX: v.showX, showY: v.showY, showW: v.showW, showH: v.showH,
        mapW: v.mapW, mapH: v.mapH,
        edgeDir: v.cursor.edgeDir, mot: v.cursor.mot, armed: v.cursor.armed, cameraState: v.cameraState,
        type: v.cursor.type, item: v.cursor.item, slot: v.cursor.slot, // [P3-C11] live cursor owner readout
        useChar: rop3.session.game.useDataChar ?? 0,
        hero: rop3.session.game.heroChar ?? 0, // [SB-04 mfix A-03] initUseChar's target cell, so the reset is assertable
      });
    }

    /** GameFrame_KeyProc '1' @0x5112c: `bl GameData_initUseChar @0x4c52c` +
     *  `Cursor_changeCursor(0) @0x34f24` — drop the armed item-use cursor back
     *  to plain inspect at the SAME world position and re-latch. [P3-C11] Both
     *  halves run on the VM seam (session.rop3IdleCursorReset). */
    function rop3IdleCursorReset() {
      if (!rop3WorldNav || rop3WorldNav.mapId !== rop3.session.mapId) rop3ResetWorldNav();
      const nav = rop3WorldNav;
      if (!nav) return 'world:no-geometry';
      // [P3-C11] KeyProc '1' @0x5112c FULL shim: GameData_initUseChar
      // (useDataChar := hero, item untouched) + Cursor_changeCursor(0) on the
      // VM's live cursor block (session.world3.cur is the single owner).
      rop3.session.rop3IdleCursorReset();
      rop3PublishIdleNav(nav);
      const v = ROP3W.rop3WorldView(rop3.session.world3);
      return `world:cursor-reset:${v.cursor.edgeDir !== ROP3_EDGE_NONE ? 'edge' : (v.cursor.eventId !== -999 ? 'latch' : 'open')}`;
    }

    /** [P3-C11] Cursor_changeHandCursor @0x361ac for the QuickMenu cancel arm
     *  (initUseChar + ITEM:=-1 + type 0) — NOT the KeyProc '1' rotation. */
    function rop3ChangeHandCursor() {
      rop3.session.changeHandCursor();
      if (rop3WorldNav) rop3PublishIdleNav(rop3WorldNav);
      return 'world:cursor-hand';
    }

    /** Room-idle mapped-key leg (GameFrame_KeyProc @0x50ed8 table arms), the
     *  SYNCHRONOUS verdict form the keydown handler needs (a keydown must
     *  reach preventDefault without an intervening await — the repaint and
     *  Cursor_pressOkKey dispatch ride a void continuation, RoP2 idle-OK
     *  parity `void rop2IdlePressOk()` @16218). Direction pair ->
     *  Cursor_moveAndCheck, OK -> Cursor_pressOkKey, CLR -> the -16 arm
     *  @0x511b8 (GameMenu_OnMsgOpen(0,1)) through the SAME hudKey seam the
     *  band taps drive. Everything sits behind the KeyProc acceptance gate;
     *  a gated key is an inert consume. */
    function rop3RoomIdleKeySync(mapped, rawKey = null) {
      if (rop3.session.wait !== null) return null;
      if ((rop3.session.funcQueue?.length ?? 0) > 0) return 'world:consume-gated:event';
      // GameFrame_KeyPressed @0x50554 only latches the first key; the room
      // gates (banner/camera/cursor motion) are KeyProc's (@0x50ef0-@0x50f2c),
      // applied by the frame processor. A gated key therefore waits in the
      // latch, never on the host clock.
      // S05-03: Retain distinct raw key identity so mixing digit and arrow aliases does not trigger double-click.
      const NATIVE_ROOM_CODES = {
        ArrowUp: -1,
        ArrowDown: -2,
        ArrowLeft: -3,
        ArrowRight: -4,
        '8': 0x32, // approved PC numpad UP -> native phone 2 UP
        '2': 0x38, // approved PC numpad DOWN -> native phone 8 DOWN
        '4': 0x34,
        '6': 0x36,
        '5': 0x35,
        Enter: -5,
        ' ': -5,
        Escape: -16,
        Backspace: -16,
      };
      const code = (rawKey && NATIVE_ROOM_CODES[rawKey] !== undefined)
        ? NATIVE_ROOM_CODES[rawKey]
        : { up: -1, down: -2, left: -3, right: -4, OK: -5, CLR: -16 }[mapped];
      if (code !== undefined) {
        if (!rop3WorldNav || rop3WorldNav.mapId !== rop3.session.mapId) rop3ResetWorldNav();
        // GameFrame_KeyPressed @0x50594 stores sample 1 (hold stamp and the
        // next click's previous stamp) and samples again at @0x505ac for the
        // 199 ms compare. The second sample is taken independently.
        const keyWallNow = typeof rop3WallNow === 'function' ? rop3WallNow() : performance.now();
        const keyCompareNow = typeof rop3WallNow === 'function' ? rop3WallNow() : keyWallNow;
        const accepted = rop3.session.world3KeyDown(code, keyWallNow, keyCompareNow);
        // GameFrame_KeyPressed @0x50554 only latches the key; GameFrame_Process
        // runs KeyProc on the scheduled frame (@0x51eac / @0x51ed4) — never on
        // the host input event. A quick down/up before that frame is cleared by
        // GameFrame_KeyReleased @0x51250-@0x51264 and never opens a menu.
        if (rop3WorldNav) rop3PublishIdleNav(rop3WorldNav);
        if (accepted === false) return `world:key-latched:${mapped}`;
        const v = ROP3W.rop3WorldView(rop3.session.world3);
        if (code === -5 || code === 0x35) return 'world:key-ok';
        if (code === -16) return 'hud:-16:pending';
        return `world:step:${mapped}:${v.cursor.edgeDir !== ROP3_EDGE_NONE ? 'edge' : (v.cursor.eventId !== -999 ? 'latch' : 'open')}`;
      }
      return null;
    }

    /** EventMgr_KeyPressed @0x4964c legs for the three text waits the keydown
     *  used to drop (keyboard-dead-in-dialogue-waits) — synchronous mutate +
     *  verdict. The text box is painted by the next scheduled EventMgr_Render,
     *  never by the key callback (keyPressedInTextBox @0x48c84 tails to
     *  EventMgr_initTextBox @0x48b8c, which only clears state):
     *   - dialogue: OK(-5) pages through the host page cursor and closes only
     *     at the last page (@0x496a0 isOkKey -> @0x49844 tail
     *     keyPressInTextBox @0x48c0c); every other mapped key is ignored.
     *   - select: the up/down pair ('8'/'2' + -1/-2 @0x496b0-@0x496c8) moves
     *     the row cursor (@0x77970 tail), OK confirms the CURSOR row
     *     (@0x48cdc family), CLR(-16) opens the GameMenu over the parked
     *     select (@0x49804-@0x4983c TimerPause/RTimerPause/STimerPause +
     *     GameMenu_OnMsgOpen(0,1) @0x59108) — the selectBack seam.
     *   - popup: OK releases (@0x49730 arm).
     *  While _bSkipEvent holds EVERY key is ignored (@0x49664). */
    function rop3WaitKeySync(snap, mapped) {
      if (snap.skipping === true) return 'skip:consume';
      if (snap.wait === 'dialogue' || rop3.session?._dialogueRetirePending === true) {
        if (mapped !== 'OK') return 'dialogue:swallow';
        // EventMgr_keyPressedInTextBox @0x48c0c mutates only: the reveal jump
        // (@0x48c88/@0x48c8c) or initTextBox (@0x48c84 -> @0x48b8c). No
        // renderer/interpreter call happens in the key callback.
        const step = rop3AdvanceDialogueTap(); // VM/page mutation is synchronous
        return step === 'page' ? 'advance-page' : step === 'close' ? 'advance' : `advance:${step}`;
      }
      if (snap.wait === 'select') {
        if (mapped !== 'up' && mapped !== 'down' && mapped !== 'OK' && mapped !== 'CLR') return 'select:swallow';
        syncRoP3SelectMount(snap);
        const out = rop3Host.select.handleKey(mapped); // cursor move / confirm / back are synchronous
        // [S14-07 / S19-V01] EventMgr_KeyPressed @0x496c8-@0x49724 changes the row and does not
        // call tickTextBox @0x48384 or Render. The next EventMgr_Render @0x4c368 draws the faces,
        // prompt and rows together; a room fill here would erase the battle layer.
        publishRoP3VmState();
        return `select:${out ?? 'none'}`;
      }
      if (snap.wait === 'closeUp') { // [rop3-parity-vm] op53 OK arm @0x497dc
        if (mapped !== 'OK') return 'closeUp:swallow';
        rop3.session.releaseCloseUp();
        return 'closeUp';
      }
      if (snap.wait === 'popup' || rop3.session?._popupRetirePending === true || rop3.session?.popupAckedThisFrame?.() === true) {
        if (mapped !== 'OK') return 'event-blocked';
        // EventMgr_KeyPressed @0x497c4-@0x497cc: the descriptor closes at the
        // key but the event owner survives to the next EventMgr_Render tick;
        // a second OK in that interval cannot acknowledge the next notice.
        if (rop3.session.popupAckedThisFrame?.() === true || rop3.session._popupRetirePending === true) return 'popup:ack-wait';
        rop3.session.dismissPopup();
        void rop3RepaintAfterTap().catch(() => { /* repaint best-effort */ });
        return 'popup';
      }
      if ((rop3.session?.funcQueue?.length ?? 0) > 0) {
        return 'event-blocked';
      }
      return null;
    }

    /** Repaint the room (and a held dialogue page) after a world dispatch so
     *  the frozen renderer matches the VM's post-dispatch state. Dialogue
     *  repaints go through the host paging cursor so a held multi-page
     *  string resumes on its current page instead of restarting or closing. */
    async function rop3RepaintAfterTap() {
      const snap = rop3.session.snapshot();
      const text = snap.wait === 'dialogue' ? (snap.dialogue?.rawText ?? '') : '';
      if (text) {
        const view = syncRoP3DialoguePaging(snap);
        // [rop3-host-r4] an input-only repaint: advance:false keeps the room
        // state (particle clock, moving camera, object cells) on the last
        // native frame; the next timer frame advances it once.
        await rop3PaintRoomAndDialogue(text, {
          page: rop3DialoguePaging.pageIndex,
          mode: snap.dialogue?.mode ?? 0,
          opcode: snap.dialogue?.opcode ?? null,
          battleFace: snap.dialogue?.battleFace === true,
          charId: snap.dialogue?.charId ?? null,
          animate: false,
        });
        canvas.dataset.rop3DialoguePage = String(view?.pageIndex ?? 0);
        canvas.dataset.rop3DialoguePages = String(view?.pageCount ?? 1);
        canvas.dataset.rop3DialogueHasMore = view?.hasMore ? '1' : '0';
      } else {
        rop3DialoguePaging = { key: null, pageIndex: 0, pageCount: 0, hasMore: false };
        await rop3PaintRoomAndDialogue('', { animate: false });
      }
      publishRoP3VmState();
    }

    /** The pump runs a parked tap-dispatch chunk to completion (the player
     *  resolved its last wait): re-publish rop3WorldDispatch with the FULL op
     *  journal (completed:true, waitAfter:null). A chunk that WALKED while the
     *  pump drained its pacing waits republishes on the NEW map instead of
     *  being dropped: mapAfter/transition/mapLoad are the walk's own effects. */
    function rop3FinishWorldDispatchJournal() {
      const p = rop3WorldPendingDispatch;
      if (!p) return;
      const session = rop3.session;
      if (session.error) { rop3WorldPendingDispatch = null; return; }
      if (session.mapId !== p.mapBefore) {
        rop3WorldPendingDispatch = null;
        if (session.effects.length < p.effectsBefore) return; // a load rebuilt the bank
        canvas.dataset.rop3WorldDispatch = JSON.stringify({
          verb: p.verbLabel, kind: p.kind, trigger: p.trigger, eventId: p.eventId,
          dispatched: true, mapBefore: p.mapBefore, mapAfter: session.mapId,
          waitAfter: session.wait ?? null, completed: true,
          effects: session.effects.slice(p.effectsBefore).map((e) => e.type).slice(0, 48),
        });
        return;
      }
      if (session.wait !== null || (session.funcQueue?.length ?? 0) > 0) return;
      rop3WorldPendingDispatch = null;
      if (session.effects.length < p.effectsBefore) return; // a load rebuilt the bank
      canvas.dataset.rop3WorldDispatch = JSON.stringify({
        verb: p.verbLabel, kind: p.kind, trigger: p.trigger, eventId: p.eventId,
        dispatched: true, mapBefore: p.mapBefore, mapAfter: session.mapId,
        waitAfter: null, completed: true,
        effects: session.effects.slice(p.effectsBefore).map((e) => e.type).slice(0, 48),
      });
    }

    // ---------------------------- pointer routing ----------------------------
    /** SKIP taps consumed while fast-forward holds (the drain counter the
     *  skip leg observes: every left-softkey event tap arms setSkipEvent and
     *  the rAF pump's tickSkipping does the multi-page drain). */
    let rop3SkipTaps = 0;
    // ---- RoP3 dialogue paging (mirrors the RoP2 host paging above) ----
    // The VM publishes ONE dialogue wait per string and knows nothing of pages;
    // the host owns the page turn at the ladder width for the dialogue's own
    // mode/opcode. The tracked page is keyed to the live dialogue text so a
    // fresh text starts at page 0, and `hasMore` from the committed
    // render-layer paging API decides "turn page" vs "close".
    let rop3DialoguePaging = { key: null, pageIndex: 0, pageCount: 0, hasMore: false };
    function rop3DialogueKey(snap) {
      const d = snap?.dialogue;
      return d ? `${snap.mapId}:${d.mode}:${d.textId}` : null;
    }
    /** Resolve (and cache) the live dialogue's page view; a null view means no
     *  pageable text (the painter draws nothing and the tap closes). */
    function syncRoP3DialoguePaging(snap) {
      const key = rop3DialogueKey(snap);
      if (!key) { rop3DialoguePaging = { key: null, pageIndex: 0, pageCount: 0, hasMore: false }; return null; }
      if (rop3DialoguePaging.key !== key) {
        rop3DialoguePaging = { key, pageIndex: 0, pageCount: 0, hasMore: false };
      }
      const d = snap.dialogue;
      const view = rop3DialoguePageView(d.rawText, rop3DialoguePaging.pageIndex, { mode: d.mode ?? 0, opcode: d.opcode ?? null });
      if (!view) return null;
      rop3DialoguePaging.pageIndex = view.pageIndex;
      rop3DialoguePaging.pageCount = view.pageCount;
      rop3DialoguePaging.hasMore = view.hasMore;
      return view;
    }
    /** One OK tap over a dialogue: turn the page while one remains, else ask
     *  the VM to advance (native closes only at the whole string). Never
     *  skips to the end, never closes early; the caller repaints. */
    function rop3AdvanceDialogueTap() {
      const session = rop3.session;
      const live = session.snapshot();
      if (live.wait !== 'dialogue' || !live.dialogue) return 'none';
      if (live.skipping === true) return 'skipping'; // keys ignored while skip holds
      // [rop3-parity-vm] counted box: keyPressedInTextBox @0x48c28 ignores OK
      // (even the reveal-complete) while the [em+0x80] dwell is > 0.
      if (Number.isInteger(live.dialogue.dwell) && live.dialogue.dwell > 0) return 'dwell';
      // [p3-G2] OK-to-complete the typing (audit dialogue-typewriter-missing):
      // EventMgr_keyPressedInTextBox @0x48c44 — while EventMgr_isProceedTalk
      // @0x417bc says (+0x98 < +0x9c) the FIRST OK jumps the cursor to the
      // page end (@0x48c88 ldr r3,[r4,#0x9c] / @0x48c8c str r3,[r4,#0x98])
      // and is SWALLOWED (pop @0x48c90) — no page turn, no close. The
      // cursor jump itself lives in boot (completeDialogueReveal).
      const rop3Key = rop3.completeDialogueReveal(); // [rop3-parity-dialogue] the native box owns pages too
      if (rop3Key === 'reveal') {
        canvas.dataset.rop3DialogueReveal = 'completed';
        return 'reveal';
      }
      const view = rop3Key === 'close' ? null : syncRoP3DialoguePaging(live);
      if (rop3DialogueAdvance(view) === 'page') {
        rop3DialoguePaging.pageIndex += 1;
        canvas.dataset.rop3DialogueTurn = `${rop3DialoguePaging.pageIndex + 1}/${rop3DialoguePaging.pageCount}`;
        return 'page';
      }
      // keyPressedInTextBox @0x48c84 (initTextBox) and @0x48ccc (initBattleTextBox
      // when [em+0x74] is set @0x48c70) both clear the box and leave the next
      // instruction for the following tickEvent (@0x4bf08/@0x4bf6c).
      if (typeof session.acknowledgeDialogueClose === 'function') {
        session.acknowledgeDialogueClose();
      } else {
        session.advanceDialogue();
      }
      rop3DialoguePaging = { key: null, pageIndex: 0, pageCount: 0, hasMore: false };
      return 'close';
    }
    async function routeRoP3LogicalTap(lx, ly) {
      try { rop3Host.audio.noteGesture(); } catch { /* autoplay retry is best-effort */ }
      let snap;
      try { snap = rop3.session.snapshot(); } catch { return; }
      if (snap.error) return;
      let verdict;
      if (!rop3GameStarted) {
        if (rop3PendingLoadWhat5 || rop3Host?.pendingLoadWhat5) {
          canvas.dataset.rop3SoftkeyTap = `${lx},${ly}:consume-no-owner`;
          return;
        }
        if (rop3Host.saves?.quickSavePopup
          && ((rop3Host.saves.status?.().quickSaveState ?? 1) !== 0 || rop3Shell.leaf?.kind === 'sys')) {
          const saveState = rop3Host.saves.status?.().quickSaveState ?? 1;
          if (saveState === 0 && rop3Shell.leaf?.kind === 'sys') {
            // A manual notice leaves SysMenu_checkTouchPoint @0x55cf8 live:
            // the scan runs through the same SysMenu element (and its inherited
            // title touch bank) and dispatches SysMenu_select(curSel).
            verdict = `leaf:${rop3PreGameSysTap(lx, ly)}`;
          } else if (rop3Host.saves.saveStep === 4) {
            verdict = (() => (typeof handleBlockedSaveTouch === 'function' ? handleBlockedSaveTouch(rop3Host.saves, typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null) : 'quicksave:blocked-ignore'))();
          } else {
            const r = rop3Host.saves.tap();
            verdict = `quicksave:${r?.closed === true ? 'ok-close' : (r?.consumed === true ? `ok-hold:${r.step}` : 'none')}`;
          }
          canvas.dataset.rop3SoftkeyTap = `${lx},${ly}:${verdict}`;
          return;
        }
        if (rop3Shell.front) verdict = `front:${rop3Host.front.handlePointer(lx, ly) ?? 'none'}`;
        else if (rop3Shell.collection) verdict = `collection:${handleRoP3CollectionTap(lx, ly)}`;
        else if (rop3Shell.titleLeaf) verdict = `title-leaf:${rop3DeferTitleLeafTap(lx, ly)}`; // [P3-C27] Render-tail act
        else if (rop3Shell.leaf?.kind === 'timeline') verdict = `leaf:${rop3NbTap(lx, ly)}`;
        else if (rop3Shell.leaf?.kind === 'sys') verdict = `leaf:${rop3PreGameSysTap(lx, ly)}`;
        else if (rop3Shell.menu) verdict = `menu:${rop3GameMenuTap(lx, ly)}`;
        else if (rop3Host.saves?.quickSavePopup && !rop3Host.saves.quickSavePopup.deferred) {
          const isManual = typeof rop3Host.saves?.status === 'function' && rop3Host.saves.status()?.quickSaveState === 0;
          if (isManual) {
            // [S07-R2-12] Manual save notice belongs strictly to SysMenu (SysMenu_checkTouchPoint @0x55cf8).
            // Outside of SysMenu, it must not intercept pointer input.
            verdict = `title:${rop3Host.title.handlePointer(lx, ly) ?? 'none'}`;
          } else if (rop3Host.saves.saveStep === 4) {
            verdict = (() => (typeof handleBlockedSaveTouch === 'function' ? handleBlockedSaveTouch(rop3Host.saves, typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null) : 'quicksave:blocked-ignore'))();
          } else {
            const r = rop3Host.saves.tap();
            verdict = `quicksave:${r?.closed === true ? 'ok-close'
              : r?.deferred === true ? 'ok-defer'
                : (r?.consumed === true ? `ok-hold:${r.step}` : 'none')}`;
          }
        }
        else verdict = `title:${rop3Host.title.handlePointer(lx, ly) ?? 'none'}`;
        canvas.dataset.rop3SoftkeyTap = `${lx},${ly}:${verdict}`;
        return;
      }
      if (rop3Host.menu.status().popup) {
        verdict = `quicksave:${rop3Host.menu.handlePointer(lx, ly) ?? 'none'}`;
      // [p3-G3] quicksave-done-popup-tap-trap: QuickSave_checkTouchPoint
      // @0x52444-@0x52454 is literally `mvn r0,#4 (= -5 OK); bl
      // MainFrame_KeyPressed @0x6da88; b MainFrame_initTouchPoint @0x6e1d8`
      // — ANY point is the OK key (the only dismiss path on a touch phone).
      // The port swallowed every tap (the DONE popup soft-locked touch-only
      // players); the tap now rides the machine's own OK leg.
      // [P3-C33 / A-01] SysMenu_checkTouchPoint @0x55cf8 takes a tap only at step 1
      // (anywhere = OK, @0x55dd0-@0x55e18) and step 0. Step 4 (the 0x14 noSave refusal)
      // branches to @0x55d94/MainFrame_initTouchPoint and ignores canvas taps; only an OK
      // re-select (@0x56800-@0x5680c) closes it.
      } else if (rop3Host.saves.quickSavePopup
        && ((rop3Host.saves.status?.()?.quickSaveState ?? 1) !== 0
          || (typeof rop3Shell !== 'undefined' && rop3Shell?.leaf?.kind === 'sys'))) {
        // A manual notice (state 0) is SysMenu's: SysMenu_checkTouchPoint
        // @0x55cf8 is only reached from SysMenu_Render @0x5700c. After a tab
        // change (SysMenu_KeyPressed @0x59738 -> GameMenu_LeftRight @0x56318
        // -> GameMenu_select @0x55c68) CharMenu_Render @0x33f34 owns the frame
        // and its CharMenu_checkTouchPoint @0x33c0c dispatches CLR for act
        // 15004 without reading or clearing _iSaveStep (0x33ce4 -> 0x33e00).
        // The scripted QuickSave (state 1) keeps its QuickSave_checkTouchPoint
        // @0x52444 ownership anywhere.
        // [S08-V01-HELP-OWNER] SysMenu_select @0x567b8/@0x567a8 opens Help/Quit
        // through *_OnMsgOpen, which installs its own element callbacks via
        // MainFrame_ElementAt (HelpMenu_OnMsgOpen @0x52d48): the subleaf owns
        // touch from then on, while the native save word stays frozen
        // (SysMenu_Render @0x5700c stops running, so neither ProcessSave nor
        // the touch check runs). Route the tap through the active subleaf
        // instead of latching another System OK into the save machine.
        const sysSubLeafOwnsTap = Boolean(typeof rop3Shell !== 'undefined'
          && rop3Shell?.leaf?.kind === 'sys' && rop3Shell.leaf.subLeaf);
        if (sysSubLeafOwnsTap) {
          // HelpMenu_Render @0x56d80-@0x56d98 and QuitGame_Render
          // @0x56adc-@0x56ae8 return before their touch check while the
          // in-game paper is still moving (paper != 0xe), so the act
          // MainFrame_PointPress stored through stuOnEvent @0x6e498 stays
          // pending and the first settled render consumes it
          // (@0x56ee8/@0x56efc, QuitGame @0x56c84). Queue every Help/Quit
          // press, not only the settled ones: the subleaf tap gate
          // (rop3SysSubLeafTap) keeps it until its own render opens.
          verdict = `shell:${rop3DeferShellTap(lx, ly)}`;
        } else if (rop3Host.saves.saveStep === 4) {
          verdict = (() => (typeof handleBlockedSaveTouch === 'function' ? handleBlockedSaveTouch(rop3Host.saves, typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null) : 'quicksave:blocked-ignore'))();
        } else {
          // [S15-07 / S08-V01] Manual save: SysMenu_checkTouchPoint @0x55cf8 runs AFTER
          // SysMenu_ProcessSave @0x5703c, so a tap during steps 3/2 or step 1 is retained
          // (MainFrame_setTouchPoint @0x6e0f4) and the render tail consumes it.
          // Scripted QuickSave keeps the immediate QuickSave_checkTouchPoint @0x52444 / -5 swallow.
          const tapX = typeof lx !== 'undefined' ? lx : null;
          const tapY = typeof ly !== 'undefined' ? ly : null;
          let act = -1;
          if (tapX !== null && tapY !== null && typeof rop3LeafBankAct === 'function' && typeof rop3Shell !== 'undefined' && rop3Shell?.leaf?.kind === 'sys') {
            act = rop3LeafBankAct('sys', tapX, tapY)?.act ?? -1;
          }
          const r = rop3Host.saves.tap(tapX, tapY, act);
          // [S08-V01-STALE-ACT] This press latched a fresh point, so it
          // supersedes any older shell act (stuOnEvent @0x8fc5c overwrites the
          // live act on every press; the shell route cannot run while the
          // popup stands, so a queued shell act is always older): drop it so
          // the render consumes the touch once.
          if (r?.deferred === true && typeof rop3ShellPendingTap !== 'undefined') rop3ShellPendingTap = null;
          verdict = `quicksave:${r?.closed === true ? 'ok-close'
            : r?.deferred === true ? 'ok-defer'
              : (r?.consumed === true ? `ok-hold:${r.step}` : 'none')}`;
          if (r?.closed === true) publishRoP3VmState();
        }
      } else if (snap.wait === 'gameover') {
        ensureRoP3GameOverMount();
        verdict = `gameover:${rop3Host.gameover.handlePointer(lx, ly) ?? 'none'}`;
      } else if (snap.wait === 'credits') {
        ensureRoP3CreditsMount();
        verdict = `credits:${rop3Host.credits.handlePointer(lx, ly) ?? 'none'}`;
      } else if (isRoP3SkipPoint(lx, ly) && rop3SkipEntryAllows(snap)) {
        // EventMgr_checkTouchPoint @0x49878 zone test FIRST: the left softkey
        // is 0x23, but EventMgr_Proc @0x49948 applies it once. Two DOWNs
        // before that Proc keep the first positive X.
        verdict = queueRoP3EventTouch(lx, ly, 'skip') ? 'skip:latched' : 'skip:busy';
      } else if (snap.wait === 'dialogue') {
        if (snap.skipping === true) {
          // Every key is ignored while _bSkipEvent holds (@0x37914): the
          // tap is consumed and the skip tick owns progress.
          verdict = 'skip:consume';
        } else {
          // [S05-02] Native MainFrame_ElementPointXY @0x6e298 / setTouchPoint @0x6e0f4:
          // Touch down latches the first coordinate while pendingX > 0; it performs NO textbox action at DOWN.
          // EventMgr_Proc @0x49924 -> checkTouchPoint @0x49878 delivers KeyPressed(-5) during the next Process phase.
          const pending = (typeof rop3DialogueTouchPending !== 'undefined' && rop3DialogueTouchPending !== null)
            ? rop3DialogueTouchPending
            : (rop3?.dialogueTouchPending ?? null);
          // One EventMgr point: a skip/popup/close-up/select X > 0 already
          // holds the slot (MainFrame_setTouchPoint @0x6e120).
          const eventHeld = typeof rop3EventPointHeld === 'function' && rop3EventPointHeld();
          if (eventHeld || (pending && pending.lx > 0)) {
            verdict = 'dialogue:busy';
          } else {
            if (typeof rop3EventTouchPending !== 'undefined') rop3EventTouchPending = null;
            if (typeof rop3SelectTouchPending !== 'undefined') rop3SelectTouchPending = null;
            const pt = { lx: Math.trunc(lx), ly: Math.trunc(ly) };
            if (typeof rop3DialogueTouchPending !== 'undefined') rop3DialogueTouchPending = pt;
            if (rop3) rop3.dialogueTouchPending = pt;
            verdict = 'dialogue:latched';
          }
        }
      } else if (snap.wait === 'select') {
        // [p3-G3] select-tap-commits-row-zero + select-right-softkey-opens-menu
        // + select-surface-never-mounted: the tap answers through the MOUNTED
        // select surface. EventMgr_checkTouchPoint @0x49878 (select-live):
        // answered guard (@0x4989c), RIGHT softkey zone FIRST (@0x498ac
        // bl MainFrame_checkPointSoftKey2 @0x6dde8 -> @0x498d0 `mvn r0,#0xf`
        // injects -16 -> the EventMgr_KeyPressed @0x49804 arm pauses the
        // clocks and opens GameMenu_OnMsgOpen(0,1) @0x59108 with the SELECT
        // LEFT PARKED), then EventMgr_checkTouchSelect @0x41dc4 walks the row
        // rects: a NON-cursor row MOVES the cursor (@0x41f10 strhne), the
        // CURSOR row injects -5 (confirm @0x41f20), a row miss is an inert
        // consume. respondSelect(0) from any point is gone.
        if (rop3Shell.menu !== null || rop3Shell.leaf !== null) {
          // The parked select under an open GameMenu: the shell owns input.
          verdict = rop3Shell.menu
            ? `shell:${rop3DeferShellTap(lx, ly)}`
            : (rop3Shell.leaf?.kind === 'item'
              ? `shell:${rop3DeferQmTap(lx, ly)}`
              : (rop3Shell.leaf?.nb
                ? `shell:${rop3DeferNbTap(lx, ly)}`
                : `shell:${rop3Host.menu.handlePointer(lx, ly) ?? 'none'}`));
        } else {
          syncRoP3SelectMount(snap);
          // [S01-04] Native EventMgr_OnMsgEvent @0x41f54 -> MainFrame_setTouchPoint @0x6e0f4:
          // Latch signed16 coordinates; refuse replacement while pendingX > 0.
          // EventMgr_Proc @0x49924 polls touch and consumes via EventMgr_checkTouchPoint @0x49878,
          // calling rop3Host.select.handlePointer before clearing with initTouchPoint @0x6e1d8.
          const selectHeld = typeof rop3EventPointHeld === 'function' && rop3EventPointHeld();
          if (!selectHeld && (typeof rop3SelectTouchPending === 'undefined' || rop3SelectTouchPending === null || !(rop3SelectTouchPending.lx > 0))) {
            if (typeof rop3EventTouchPending !== 'undefined') rop3EventTouchPending = null;
            if (typeof rop3DialogueTouchPending !== 'undefined') rop3DialogueTouchPending = null;
            if (rop3) rop3.dialogueTouchPending = null;
            if (typeof rop3SelectTouchPending !== 'undefined') {
              rop3SelectTouchPending = { lx: Math.trunc(lx), ly: Math.trunc(ly) };
            }
            verdict = 'select:latched';
          } else {
            verdict = 'select:busy';
          }
        }
      } else if (snap.wait === 'popup') {
        // Over the QuickMenu the notice is EventMgr_isNtPopup: the bag's own
        // checkTouchPoint answers it (-5 -> Item_checkGetItemList, @0x87ba0).
        if (rop3Shell.leaf?.kind === 'item' && rop3Shell.leaf.qm) verdict = `shell:${rop3Host.menu.handlePointer(lx, ly) ?? 'none'}`;
        else if (rop3.session.popupAckedThisFrame?.() === true) verdict = 'popup:ack-wait';
        else verdict = queueRoP3EventTouch(lx, ly, 'popup') ? 'popup:latched' : 'popup:busy';
      } else if (snap.wait === 'closeUp') {
        // [rop3-parity-vm] op53 close-up hold: the OK arm @0x497dc-0x497f4
        // runs from EventMgr_Proc, not from the pointer callback.
        verdict = queueRoP3EventTouch(lx, ly, 'closeUp') ? 'closeUp:latched' : 'closeUp:busy';
      } else if (snap.wait === 'minigame') {
        if (!rop3Mini) mountRoP3Minigame();
        if (!rop3Mini) {
          verdict = 'minigame-unmounted';
        } else {
          // MiniGame_checkTouchPoint @0x7d0f0: the popup gate or the slot's
          // stu walk; at most ONE injected key per touch.
          const act = rop3Mini.stu ? rop3Mini.stu.onEvent(TOUCH_PRESS, lx, ly) : -1;
          // [S14-02] MainFrame_setTouchPointTime @0x6e3b8: 0x6e3dc-0x6e3ec reads
          // signed _tPointX and returns while it is > 0, so only the first
          // admitted DOWN since the frame's MainFrame_initTouchPoint fills x/y
          // and reaches the act==15000 KeyPressed(-5) at 0x6e42c-0x6e448.
          // stuOnEvent still runs for every admitted DOWN (0x6e498).
          const firstPress = !((rop3Mini.touchPointX | 0) > 0);
          if (firstPress) rop3Mini.touchPointX = lx;
          // [P3-C39] slots 8/9: MainFrame_PointPress @0x6e464 -> stuOnEvent (@0x6e498) -> nBASE_PointPress =
          // MainFrame_setTouchPointTime @0x6e3b8, which sends MiniGame_KeyPressed(-5) AT THE PRESS for act 15000
          // (@0x6e440/@0x6e448). The frame's checkTouchPoint still runs (routine @0x7d1d0 is a no-op in play;
          // the popup preamble closes INTRO/RESULT exactly once — KeyPressed latches only on NOKEY @0x7d75c).
          const pressKey = firstPress ? rop3MiniPointTimeKey(rop3Mini.slot, act) : null;
          if (pressKey !== null) rop3MiniStep({ type: 'key', key: pressKey });
          const out = rop3MiniStep({ type: 'touch', act }); // consumed by the next frame's checkTouchPoint @0x7d0f0
          // v6 admission (mid 197): the DOWN is tracked however the guest
          // answers it, so the later UP has a gesture to close (a resolve
          // inside the step leaves nothing mounted to track).
          verdict = out === 'loader' ? 'minigame:loading' : (pressKey !== null ? 'minigame:touch:press' : 'minigame:touch');
        }
      // [rop3-host-r4]
      } else if (snap.wait === 'screenFx' || snap.wait === 'delay' || snap.wait === 'yield') {
        // EventMgr_Render @0x4c02c early-exits while tickEvent == 0 (a fade /
        // screen effect / delay owns the interpreter): the touch never reaches
        // the textbox or the world. Consume it with NO state change.
        verdict = 'consume-fade';
      // [rop3-host-r4]
      } else if (snap.wait === 'title') {
        // _eventManager+0x370 (op62/op48 GameFrame_loadTitleImg @0x3ec18) is the
        // SIGNED map-title banner counter: while the title wait owns the frame
        // EVERY tap is swallowed by the GameFrame_KeyProc 0x44d58 acceptance
        // gate ABOVE the key jump table — an inert consume, never a world
        // dispatch or a cursor move. The rAF pump frees the banner (and the
        // wait) at step 25. This is H6's banner arm: the resolver's generic
        // busy gate can only name `busy`, never the banner gate.
        rop3PublishWorldGate('banner');
        canvas.dataset.rop3WorldTap = JSON.stringify({ x: lx, y: ly, type: 'consume-gated', reason: 'banner', mapId: rop3.session.mapId });
        canvas.dataset.rop3WorldVerb = 'refused:banner';
        verdict = 'consume-gated:banner';
      } else {
        // [P3-C42] The HUD band (T_D_IG page 0) exists only on the GameFrame element: QuickMenu_setState
        // @0x87ef0 stuSetPage()s it away (stuSetPage @0x90154 = stuClear + attach), MissionMenu/MiniMap set
        // 0xa/0xc, and the GameMenu rebinds the stu bank to td/T_D_GM (GameMenu_LoadRes @0x590dc, back only at
        // GameFrame_loadFromGameMenu @0x4f92c). While any shell surface is up its own pages answer EVERY tap —
        // the band is never asked, not even as a miss fallback.
        // GameFrame_PointPress @0x6e464 hands every tap (HUD hit, miss or inert) to the press seam
        // (stuOnEvent @0x6e498 + MainFrame_setTouchPoint @0x6e0f4).
        const hud = (rop3Shell.menu || rop3Shell.leaf) ? null : rop3Host.hud?.handlePointer(lx, ly);
        if (hud && hud.startsWith('key:')) verdict = `hud:${hud}`;
        // GameMenu Render tail: only a settled sheet consumes a stored act
        // (every *_Render returns before its checkTouchPoint while the paper
        // moves); a moving sheet retains the queued act in stu slot.
        else if (rop3Shell.menu) verdict = `shell:${rop3DeferShellTap(lx, ly)}`;
        else if (rop3Shell.leaf?.kind === 'item') verdict = `shell:${rop3DeferQmTap(lx, ly)}`;
        else if (rop3Shell.leaf?.nb) verdict = `shell:${rop3DeferNbTap(lx, ly)}`;
        else if (rop3Shell.leaf) verdict = `shell:${rop3Host.menu.handlePointer(lx, ly) ?? 'none'}`;
        else verdict = await handleRoP3WorldTap(lx, ly);
      }
      canvas.dataset.rop3SoftkeyTap = `${lx},${ly}:${verdict}`;
    }
    let rop3SoftkeyTapBusy = false;
    async function handleRoP3SoftkeyTap(event) {
      // Pack-3 presenter owns DOWN as well as the MOVE/UP path in
      // eventLogicalPoint. Without it, the CSS quad projection stays.
      if (typeof canvas.rop3DisplayPoint === 'function') {
        const point = eventLogicalPoint(event);
        if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
        await routeRoP3LogicalTap(point.x, point.y);
        return;
      }
      const rect = canvas.getBoundingClientRect?.();
      if (!rect || !rect.width || !rect.height) return;
      const clamped = clampTouchToFrame(
        ((event.clientX - rect.left) * 240) / rect.width,
        ((event.clientY - rect.top) * 400) / rect.height,
      );
      if (!clamped) return;
      await routeRoP3LogicalTap(clamped.x, clamped.y);
    }
    function runRoP3SoftkeyTap(event) {
      if (typeof rop3NativeFaulted !== 'undefined' && rop3NativeFaulted) return;
      if (!rop3InputLive()) return;
      const loaderPending = typeof rop3PendingMainMenuHandoff === 'string' && rop3PendingMainMenuHandoff.length > 0;
      if (loaderPending) return; // LoadFrame MainFrame_Null touch/key owner
      if (!isPrimaryPointerButton(event)) return;
      const p = eventLogicalPoint(event);
      if (!p) return;
      const result = rop3Gesture.pointerDown(event, p.x, p.y);
      for (const entry of result.flushed) rop3DeliverTouchUp(entry);
      if (!result.admitted) return;
      if (rop3SoftkeyTapBusy) return;
      rop3SoftkeyTapBusy = true;
      handleRoP3SoftkeyTap(event)
        .catch((error) => {
          canvas.dataset.rop3SoftkeyError = String(error?.message ?? error);
          canvas.dataset.rop3WorldInput = String(error?.message ?? error);
        })
        .finally(() => { rop3SoftkeyTapBusy = false; });
    }
    canvas.addEventListener('pointerdown', runRoP3SoftkeyTap, listenerOpts);
    setMarginTapHandler((clamped, event) => {
      if (!clamped) return;
      runRoP3SoftkeyTap(event);
    });

    // ------------------- keyboard routing (native keypad aliases) ------------
    // Named (not anonymous) so the committed host tests can extract and drive
    // the production routing; behaviour is unchanged.
    document.addEventListener('keydown', function rop3HandleKeyDown(event) {
      if (!gate.isCurrent(token)) return;
      if (typeof rop3NativeFaulted !== 'undefined' && rop3NativeFaulted) return;
      // v6 lambda188 (@0x3cea8) drops key DOWN/UP while a pause is
      // requested: hidden keys never gesture, unlock, or dispatch.
      if (!rop3InputLive()) return;
      if (isEditableKeyTarget(event.target)) return;
      try { rop3Host.audio.noteGesture(); } catch { /* D-6: keyboard-only autoplay unlock (best-effort) */ }
      // LoadFrame_setLoadWhat @0x6d750 tail-calls LoadFrame_SetElementFunc
      // @0x6d6f4, which installs MainFrame_NullKey for both key handlers
      // immediately (element slots LoadFrame_Process @0x6d8cc,
      // LoadFrame_Render @0x6d77c, MainFrame_NullKey @0x6dadc twice). Until
      // LoadFrame_Process runs on the next Process phase the loader owns
      // input: the key is inert, never delivered to the old save/event owner.
      const loaderPending = typeof rop3PendingMainMenuHandoff === 'string' && rop3PendingMainMenuHandoff.length > 0;
      if (loaderPending) {
        event.preventDefault();
        event.stopPropagation();
        canvas.dataset.rop3SoftkeyTap = `key:${String(event.key)}:loader-inert`;
        return;
      }
      const key = event.key;
      // [p3-G3] browser-digit-0-quicksave-alias — '0' IS A NATIVE KEYPAD CODE.
      // GameFrame_KeyProc @0x50ed8 caps its table at `cmp r3,#0x49` @0x50f38, so
      // 0x30 '0' -> table idx 64 @0x51044 -> shared default arm @0x51098 ->
      // isDirectionKey @0x4f740 false -> @0x510dc resets the stored key word:
      // '0' is INERT in the room. It is also Digi slot 4's digit-10 input
      // (MiniGame contract.js 0x30 -> 10, a live served family), so it must
      // reach the minigame leg. The native manual save is the GameMenu sys row
      // 'save' @15006 -> SysMenu_select(1) @0x5674c; no browser key carries it
      // (the APK's only QuickSave_OnMsgOpen callers pass r0 = 1).
      // The former in-room F5 browser shortcut bypassed the GameFrame latch and
      // the pending confirm; it is not a web-platform adaptation, so it is gone.
      // host convention: PC numpad 789/456/123 (user 2026-09-20); native phone keypad had 2 = up
      const mapped = ({
        Escape: 'CLR', Backspace: 'CLR', Enter: 'OK', ' ': 'OK', 5: 'OK',
        ArrowUp: 'up', 8: 'up', ArrowDown: 'down', 2: 'down', ArrowLeft: 'left', 4: 'left', ArrowRight: 'right', 6: 'right',
      })[key] ?? null;
      let verdict = null;
      if (!mapped) {
        if (!rop3GameStarted) {
          if ((typeof rop3PendingLoadWhat5 !== 'undefined' && rop3PendingLoadWhat5)
            || (typeof rop3Host !== 'undefined' && rop3Host?.pendingLoadWhat5)) {
            event.preventDefault();
            event.stopPropagation();
            canvas.dataset.rop3SoftkeyTap = `key:${String(key)}:none`;
            return;
          }
          // SysMenu_KeyPressed @0x59754 tails to GameMenu_LeftRight @0x56318
          // with no _iSaveStep test. Digits belong to the open SysMenu, and
          // rop3PreGameSysKey parks the manual notice on the way out.
          if (rop3Shell.leaf?.kind === 'sys' && !rop3Shell.leaf.subLeaf && (key === '1' || key === '3')) {
            const v = rop3PreGameSysKey(key);
            event.preventDefault();
            event.stopPropagation();
            canvas.dataset.rop3SoftkeyTap = `key:${key}:${v}`;
            return;
          }
          // A parked notice (deferred) is not the key owner. The mapped branch
          // below already skips it; unmapped digits follow that same guard.
          if (rop3Host.saves?.quickSavePopup && rop3Host.saves.quickSavePopup.deferred !== true) {
            const r = rop3Host.saves.handleKey(key);
            event.preventDefault();
            event.stopPropagation();
            canvas.dataset.rop3SoftkeyTap = `key:${String(key)}:quicksave:${r?.closed === true ? 'close' : (r?.step ?? 'none')}`;
            return;
          }
          let v = null;
          // NetMenu state 30 takes '1' (0x31) as OK (@0x83238); the main menu takes '#' (0x23) as SurveyMain (@0x71114).
          if (rop3Shell.front && key === '1') v = `front:${rop3Host.front.handleKey(0x31)}`;
          else if (rop3Shell.titleLeaf?.kind === 'opt' && (key === '3' || key === '1')) v = rop3TitleLeafKeyNative(key === '3' ? 0x33 : 0x31, `key:${key}`);
          else if (rop3Shell.leaf && !rop3Shell.leaf.subLeaf && (key === '3' || key === '1')) {
            if (isMovingPaperMot(rop3Shell.leaf.paper?.paperMot)) v = 'paper-moving';
            // S12-06: TimeLine_KeyPressed latches 1/3 for TimeLine_KeyProc
            // (@0x541c8, 0x5a0bc); other pre-game leaves keep the strip arm.
            else if (rop3Shell.leaf.kind === 'timeline') v = rop3PreGameTimeLineKey(key);
            else v = rop3GameMenuTabSelect(key === '3', `key:${key}`);
          }
          // S12-06: TimeLine_KeyPressed @0x541c8 stores EVERY phone keypad code,
          // including the digits/hash the browser does not map to a menu action.
          else if (rop3Shell.leaf?.kind === 'timeline' && !rop3Shell.leaf.subLeaf
            && (key === '0' || key === '7' || key === '9' || key === '*' || key === '#')) {
            if (isMovingPaperMot(rop3Shell.leaf.paper?.paperMot)) v = 'paper-moving';
            else {
              const code = key === '*' ? 0x2a : key === '#' ? 0x23 : ROP3_NB_NATIVE_KEY[key];
              v = `leaf:${rop3NbKey(code, `key:${key}`)}`;
            }
          }
          // S12-06: the ACTIVE collection element owns every key
          // (MainFrame_KeyPressed @0x6da88 dispatches the unchanged code;
          // KeywordMenu_OnMsgOpen @0x6ca10 installs KeywordMenu_KeyPressed
          // @0x6b958 in both game modes). It stores 0x31/0x33 at @0x6b9a0
          // with no immediate-action branch (@0x6ba8c/@0x6ba94 return), and
          // KeywordMenu_KeyProc @0x6cdfc clears them out-of-game (@0x6cf4c/
          // @0x6cf54 -> @0x6d028, _bInGame test @0x6d038 falls to the @0x6cf88
          // clear): no tab switch. So 1/3 reach the open KeywordMenu before
          // the parent strip's digit-drop arm below.
          else if (rop3Shell.collection && rop3Shell.collection.view === 'KeywordMenu' && (key === '3' || key === '1')) {
            v = `collection:${rop3CollKey(ROP3_NB_NATIVE_KEY[key], `key:${key}`)}`;
          }
          // GameMenu_KeyPressed @0x563a8: the digit aliases are dead on this
          // touch build (0x563c0 `bne` over the remap; table @0x564f0/@0x564f8
          // -> @0x5651c return), so '1'/'3' are consumed with no effect on the
          // strip. LEFT/RIGHT and the keypad 4/6 keep the tab arm @0x56548.
          else if (rop3Shell.menu && (key === '3' || key === '1')) v = 'menu:digit-dropped';
          else if (rop3Shell.collection && (key === '0' || key === '7' || key === '9' || key === '*' || key === '#')) {
            const code = key === '*' ? 0x2a : key === '#' ? 0x23 : ROP3_NB_NATIVE_KEY[key];
            v = `collection:${rop3CollKey(code, `key:${key}`)}`;
          }
          else if (!rop3Shell.front && !rop3Shell.collection && !rop3Shell.titleLeaf && !rop3Shell.leaf) {
            const NATIVE_PHONE_KEYS = {
              '0': 0x30, '1': 0x31, '2': 0x32, '3': 0x33, '4': 0x34,
              '5': 0x35, '6': 0x36, '7': 0x37, '8': 0x38, '9': 0x39,
              '*': 0x2a, '#': 0x23,
            };
            const code = NATIVE_PHONE_KEYS[key];
            if (code !== undefined) {
              const res = rop3Host.title.nativeKey(code);
              if (res !== 'none' && res !== null && res !== undefined) v = `title:${res}`;
            }
          }
          if (v !== null) { event.preventDefault(); event.stopPropagation(); canvas.dataset.rop3SoftkeyTap = `key:${key}:${v}`; }
          return;
        }
        // Unmapped shell keys can still be minigame pad keys (digits, '*',
        // '#'): the mounted surface gets the raw event first
        // (RoP2 mount parity — its minigame branch owns the raw key path).
        if (rop3GameStarted) {
          let snap;
          try { snap = rop3.session.snapshot(); } catch { return; }
          if (!snap.error) {
            if (snap.wait === 'minigame' || rop3Mini) {
              if (!rop3Mini) mountRoP3Minigame();
              const mgKey = rop3Mini ? rop3MiniKeyForEvent(event) : null;
              if (mgKey !== null) {
                event.preventDefault();
                event.stopPropagation();
                const out = rop3MiniStep({ type: 'key', key: mgKey });
                canvas.dataset.rop3SoftkeyTap = `key:${String(event.key)}:minigame${out === 'loader' ? ':loading' : ''}`;
              }
              return;
            }
            // [UD-1] while a SCRIPTED save notice stands the QuickSave element owns EVERY key (QuickSave_KeyPressed @0x53020
            // ignores the code): digits/'*'/'#' never fall through to the skip or hudKey legs under it.
            if (rop3Host.saves?.quickSavePopup) {
              const saveState = rop3Host.saves.status?.().quickSaveState ?? 1;
              // ORIGINAL-BUG P3-S15-R2-01: a manual notice is not modal for
              // whichever element owns the frame. SysMenu_KeyPressed @0x59730
              // hands 1/3 to GameMenu_LeftRight @0x56318, and CharMenu_KeyPressed
              // @0x33ed0-@0x33ef0 (only _bInGame is tested) forwards the next
              // digit the same way, leaving _iSaveStep at 1. Scripted
              // QuickSave_KeyPressed @0x53020 still owns every key.
              const manualOwner = saveState === 0 && !!rop3Shell.menu;
              if (manualOwner) {
                const owner = rop3Shell.leaf?.kind ?? 'menu';
                const out = rop3Host.menu.handleKey(key);
                event.preventDefault();
                event.stopPropagation();
                canvas.dataset.rop3SoftkeyTap = `key:${String(key)}:leaf:${owner}:${out ?? 'none'}`;
                return;
              }
              const r = rop3Host.saves.handleKey(key);
              if (r?.closed === true) publishRoP3VmState();
              event.preventDefault();
              event.stopPropagation();
              canvas.dataset.rop3SoftkeyTap = `key:${String(key)}:quicksave:${r?.closed === true ? 'close' : (r?.step ?? 'none')}`;
              return;
            }
            // QuickMenu_KeyPressed @0x89a4c state switch @0x89a74: notice
            // states 4..7 ignore the key value (4 -> setState(2), 5..7 ->
            // setState(0)). Phone key 0 (0x30) has no GameFrame arm but must
            // still reach the active bag, where it dismisses a failure page.
            if (key === '0' && rop3Shell.leaf?.kind === 'item' && rop3Shell.leaf.qm) {
              rop3QmKeyNative(0x30, 'key:0');
              event.preventDefault();
              event.stopPropagation();
              canvas.dataset.rop3SoftkeyTap = 'key:0:leaf:item';
              return;
            }
            // EventMgr_KeyPressed @0x49740-@0x49750: '#' over a notice popup
            // acknowledges it through EventMgr_closeEvtPopup @0x419d8, the same
            // result as OK. An item QuickMenu owns its own notice keys.
            if (key === '#' && snap.wait === 'popup' && snap.skipping !== true
              && !(rop3Shell.leaf?.kind === 'item' && rop3Shell.leaf.qm)) {
              if (rop3.session.popupAckedThisFrame?.() === true) {
                event.preventDefault();
                event.stopPropagation();
                canvas.dataset.rop3SoftkeyTap = 'key:#:popup:ack-wait';
                return;
              }
              rop3.session.dismissPopup();
              void rop3RepaintAfterTap().catch(() => { /* repaint best-effort */ });
              publishRoP3VmState();
              event.preventDefault();
              event.stopPropagation();
              canvas.dataset.rop3SoftkeyTap = 'key:#:popup';
              return;
            }
            // EventMgr_KeyPressed @0x49670/@0x49754-@0x49778: the game-over
            // input guard reads em+0x503 — once freeGameOver wrote 0xff during
            // the black cleanup draw, the EventMgr owns input even though
            // opcode 18 stays held until the next frame, and '#' arms
            // _bSkipEvent (@0x49774) instead of reaching the terminal owner.
            // The port retires the adapter at the end of the black cleanup
            // slice, so a retired adapter releases '#' to the skip arm below;
            // every other key still lands on the (inert) terminal owner,
            // exactly like the native swallow.
            const rop3ReleasedSkip = key === '#' && snap.wait === 'gameover'
              && snap.skipping !== true && rop3Host.gameover?.status?.().inputRetired === true;
            // EventMgr_keyStaff @0x41858 / QuickSave_KeyPressed @0x53020: the
            // terminal owners accept EVERY native keypad key (neither tests the
            // code in its phase), not only the mapped subset.
            if (snap.wait === 'gameover' && !rop3ReleasedSkip) {
              ensureRoP3GameOverMount();
              verdict = rop3Host.gameover.handleKey(key);
            } else if (snap.wait === 'credits') {
              ensureRoP3CreditsMount();
              verdict = rop3Host.credits.handleKey(key);
            // EventMgr_KeyPressed @0x49740-@0x49778 arms _bSkipEvent on key
            // 0x23 (the '#' phone key) for every non-select event wait; only
            // skip/gameover/staff/select/notice-popup gates divert it. A
            // cleanup-retired gameover releases '#' here too (see above).
            } else if ((key === '#' && rop3SkipEntryAllows(snap)
              && !(rop3Shell.leaf?.kind === 'item' && rop3Shell.leaf.qm)) || rop3ReleasedSkip) {
              try { rop3.session.setSkipEvent(true); } catch { /* seam best-effort */ }
              rop3SkipTaps += 1;
              publishRoP3VmState();
              canvas.dataset.rop3Skip = `skip:0x23:${rop3SkipTaps}`;
              rop3DialoguePaging = { key: null, pageIndex: 0, pageCount: 0, hasMore: false };
              event.preventDefault();
              event.stopPropagation();
              canvas.dataset.rop3SoftkeyTap = 'key:#:skip:0x23';
              return;
            // QuickMenu_KeyPressed @0x89a4c: while the bag owns the frame every
            // raw keypad key goes to QuickMenu_InvenKey, never to a world
            // shortcut ('7' @0x89934 and '9' return without opening anything).
            // '3' is GameFrame's own QuickMenu toggle arm (0x33 @0x51104), so it
            // rides the hudKey latch below and closes the bag via
            // QuickMenu_InvenKey @0x89924.
            // QuickMenu failure notices (states 4..7) dismiss on any keypad key,
            // including 0, 7, 9, *, and #.
            } else if (rop3Shell.leaf?.kind === 'item'
              && (key === '0' || key === '1' || key === '7' || key === '9' || key === '*' || key === '#')) {
              verdict = rop3Host.menu.handleKey(key);
            }
            // [p3-G3] gamemenu-digit-aliases-and-cancel-guard (the strip's
            // GameMenu_KeyPressed @0x563a8 drops '1'/'3' on this touch build:
            // @0x563c0 `cmp r3,#0; bne 0x563dc` skips the remap and the table
            // @0x564f0/@0x564f8 returns at @0x5651c; the key is still
            // dispatched to the element and comes back inert) and
            // room-idle-keyboard-inert
            // (GameFrame_KeyProc @0x50ed8: '1' @0x5112c initUseChar +
            // Cursor_changeCursor(0), '3' @0x51104 QuickMenu, '7' @0x510f0
            // MissionMenu, '9' @0x51144 MiniMap, [P3-C23] '*' @0x5106c the
            // situation key 0x2a — the latter four ride the SAME hudKey seam
            // the band taps drive, under the same KeyProc acceptance gate the
            // world taps use).
            // QuickMenu_InvenKey @0x897fc has no 0x37/0x39 arm: keys 7/9 are
            // consumed by the ACTIVE element (the bag) and never open the
            // MissionMenu/MiniMap. MissionMenu/MiniMap leaves keep their own
            // 0x37/0x39 KeyPressed (nb) and GameFrame's '3' toggles the bag.
            const leafOwnsKey = !!rop3Shell.leaf && !rop3Shell.leaf.nb
              && !(key === '3' && rop3Shell.leaf.kind === 'item');
            // [S12-11] GameMenu_KeyPressed @0x563b8: touch phone disables 1/3 tab shortcuts on main strip.
            // S12-05: in-game notebook leaves accept shortcut 0 (illustration close-up) and 1/3 (tab switch).
            // S12-06: TimeLine_KeyPressed @0x541c8 / KeywordMenu_KeyPressed @0x6b9a0 store EVERY
            // admitted code; unused 7/9/*/# occupy the latch and block competitors until Proc.
            // S08-11: GameMenu_LeftRight is the OptMainMenu/SysMenu 1/3 arm too: a mounted
            // Options/System main sheet or parent strip forwards 1/3 into menu.handleKey.
            if ((rop3Shell.leaf?.nb && ['char', 'keyword', 'timeline'].includes(rop3Shell.leaf.kind) && key === '0')
              || (rop3Shell.leaf?.nb && ['keyword', 'timeline'].includes(rop3Shell.leaf.kind)
                && (key === '7' || key === '9' || key === '*' || key === '#'))
              || (rop3Shell.menu && (key === '1' || key === '3')
                && (!rop3Shell.leaf || (!rop3Shell.leaf.subLeaf && !rop3Shell.leaf.detail)))) {
              verdict = rop3Host.menu.handleKey(key);
            } else if (!rop3Shell.menu && !leafOwnsKey && !(snap.wait !== null && snap.wait !== undefined)
              && !rop3.session?._popupRetirePending
              && !rop3.session?.popupAckedThisFrame?.()
              && (rop3.session?.funcQueue?.length ?? 0) === 0
              && (key === '1' || key === '3' || key === '7' || key === '9' || key === '*')) {
              // The digits ride the EXACT band-softkey route (H14 contract
              // app.js:19850 — "the HUD band stays live (its softkeys toggle
              // the shell through the hudKey seam)"): the keyboard leg keeps
              // the H14 toggle; the band strip itself is detached while a
              // surface owns the element (P3-C42), so it toggles the leaf
              // closed (0x37 arm `if (leaf.kind === 'mission') rop3CloseLeaf('hud:0x37:toggle')`).
              // Every room shortcut (including '1') goes through the ONE
              // GameFrame_KeyPressed latch: hudKey queues it while the KeyProc
              // gate is closed and the room tick dispatches it later.
              const k = { '1': 0x31, '3': 0x33, '7': 0x37, '9': 0x39, '*': 0x2a }[key]; // [P3-C23] keypad '*' = 0x2a (KeyProc table slot @0x5102c)
              const out = rop3Session.hudKey(k);
              verdict = (k === 0x31 && typeof out === 'string' && out.startsWith('world:'))
                ? out : `hud:0x${k.toString(16)}`;
            } else if (!rop3Shell.menu && !rop3Shell.leaf && !(snap.wait !== null && snap.wait !== undefined)
              && !rop3.session?._popupRetirePending
              && !rop3.session?.popupAckedThisFrame?.()
              && (rop3.session?.funcQueue?.length ?? 0) === 0
              && (key === '0' || key === '#')) {
              rop3.session.world3KeyDown(key.charCodeAt(0), performance.now());
              verdict = `world:key-latched:${key}`;
            }
          }
        }
        if (verdict !== null && verdict !== undefined) {
          event.preventDefault();
          event.stopPropagation();
          canvas.dataset.rop3SoftkeyTap = `key:${String(key)}:${verdict}`;
        }
        return;
      }
      let snap;
      try { snap = rop3.session.snapshot(); } catch { return; }
      if (snap.error) return;
      try {
        if (!rop3GameStarted) {
          if ((typeof rop3PendingLoadWhat5 !== 'undefined' && rop3PendingLoadWhat5)
            || (typeof rop3Host !== 'undefined' && rop3Host?.pendingLoadWhat5)) verdict = 'none';
          else if (rop3Host.saves?.quickSavePopup
            && ((rop3Host.saves.status?.().quickSaveState ?? 1) !== 0 || rop3Shell.leaf?.kind === 'sys')) {
            const saveState = rop3Host.saves.status?.().quickSaveState ?? 1;
            // ORIGINAL-BUG P3-S15-R2-01: a manual System save notice leaves
            // SysMenu_KeyPressed @0x59600 live (no _iSaveStep guard in its key
            // table), so arrows/OK/digits still reach the hidden System menu.
            // Only the scripted QuickSave_KeyPressed @0x53020 owns every key.
            if (saveState === 0 && rop3Shell.leaf?.kind === 'sys') verdict = `leaf:${rop3PreGameSysKey(mapped)}`;
            else verdict = `quicksave:${rop3Host.saves.handleKey(mapped)?.closed === true ? 'close' : (rop3Host.saves.saveStep ?? 'none')}`;
          }
          else if (rop3Shell.front) {
            // toWipiKey (classes.dex code_item 0x3d634): KEYCODE_5 (12) -> 0x35;
            // KEYCODE_ENTER (66) and KEYCODE_DPAD_CENTER (23) -> -5.
            // ORIGINAL-BUG P3-S08-R2-V02: NetMenu state 30 accepts OK (-5) or '1' (0x31) but not numeric '5' (0x35)
            // NetMenu_KeyPressed state 30 @0x83234 accepts -5 or 0x31 only;
            // 0x35 falls through to the return @0x82f04. CashMain_KeyPressed
            // @0x70260 and RankMain_KeyPressed @0x70328 accept both -5 and 0x35.
            // GameFrame_KeyProc sends both -5 (@0x50f70) and 0x35 (@0x51058) to
            // @0x511a8, so the in-room alias stays. OptMainMenu_KeyPressed
            // @0x59da0 is a separate jump table and is not this arm.
            const code = key === '5'
              ? (rop3Host?.patchOn?.('ROP3-B18', 'rop3OnKey:netMenuDigit5') ? -5 : 0x35)
              : ROP3_OPT_NATIVE_KEY[mapped];
            verdict = `front:${rop3Host.front.handleKey(code) ?? 'none'}`;
          }
          else if (rop3Shell.collection) verdict = `collection:${rop3CollKey(ROP3_NB_NATIVE_KEY[mapped], `key:${mapped}`)}`; // the element's KeyPressed
          else if (rop3Shell.titleLeaf) verdict = rop3TitleLeafKey(mapped);
          else if (rop3Shell.leaf?.kind === 'timeline') verdict = rop3PreGameTimeLineKey(mapped);
          else if (rop3Shell.leaf?.kind === 'sys') verdict = `leaf:${rop3PreGameSysKey(mapped)}`;
          else if (rop3Shell.menu) verdict = `menu:${rop3Host.menu.handleKey(mapped)}`;
          else if (rop3Host.saves?.quickSavePopup && !rop3Host.saves.quickSavePopup.deferred) {
            const isManual = typeof rop3Host.saves?.status === 'function' && rop3Host.saves.status()?.quickSaveState === 0;
            if (isManual) {
              // [S07-R2-12] Manual save notice belongs strictly to SysMenu (SysMenu_KeyPressed @0x59600).
              // Native Help CLR tails to MainMenu_OnMsgOpen(0) @0x595c0, and MainMenu_KeyPressed
              // handles OK/UD without any save-step gate (0x70ffc, 0x71008, 0x71120).
              // Outside of SysMenu, it must not intercept keys.
              verdict = rop3Host.title.handleKey(mapped);
            } else {
              verdict = `quicksave:${rop3Host.saves.handleKey(mapped)?.closed === true ? 'close' : (rop3Host.saves.saveStep ?? 'none')}`;
            }
          }
          else verdict = rop3Host.title.handleKey(mapped);
        }
        else if (rop3Host.menu.status().popup) verdict = rop3Host.menu.handleKey(mapped);
        // [rop3-host-r4] The QuickSave modal (saves adapter step machine) is a
        // separate surface from the menu popup: route the key to it first while
        // its popup is open (QuickSave_KeyPressed @0x53020: OK releases).
        else if (rop3Host.saves.quickSavePopup) {
          // SysMenu_KeyPressed @0x59600-@0x59764: the manual save's CLR tail
          // calls DetailMenu_Close without reading _iSaveStep — the notice is
          // NOT modal for CLR. Only QuickSave_KeyPressed @0x53020 (the
          // scripted collection save) swallows every key. The pending write
          // stays parked until SysMenu_Render drives ProcessSave again
          // (mark the notice deferred so the pump stops ticking it here).
          const saveState = rop3Host.saves.status?.().quickSaveState ?? 1;
          const savePopup = rop3Host.saves.quickSavePopup;
          const manualSys = rop3Shell.menu && rop3Shell.leaf?.kind === 'sys' && !rop3Shell.leaf.subLeaf;
          if (saveState === 0 && rop3Shell.menu) { // The manual save's keyboard owner is SysMenu_KeyPressed @0x59600:
            if (manualSys && rop3Host?.patchOn?.('ROP3-B04', 'rop3OnKey:modalSave', { mapped })) {
              verdict = rop3HandleModalManualSaveKey(mapped);
            } else if (manualSys && mapped === 'CLR') {
              // ORIGINAL-BUG P3-S06-19: SysMenu_KeyPressed @0x59760-64 tail-calls
              // DetailMenu_Close without reading _iSaveStep, so the save notice
              // is not modal for CLR; the pending write is parked off-screen
              // and the next SysMenu_OnMsgOpen entry zeroes it away.
              savePopup.deferred = true;
              verdict = `quicksave:clr:${rop3CloseLeaf('key:CLR')}`;
            } else {
              // ORIGINAL-BUG P3-S15-R2-01: the manual notice is not modal for the
              // System element either: SysMenu_KeyPressed @0x59768 dispatches OK
              // to SysMenu_select(curSel) @0x5674c and @0x5977c sends UP/DOWN to
              // MenuFrame_keyUpDown, so the hidden cursor/row actions still run
              // (the Save row closes at step 1, but Help @0x567b8 opens and
              // leaves _iSaveStep = 1).
              verdict = `menu:${rop3Host.menu.handleKey(mapped)}`;
            }
          } else if (saveState === 0 && savePopup?.deferred) {
            // A deferred manual notice with no element (the CLR bypass left it
            // parked): it is not the active key owner, so drop it and let the
            // room key through.
            rop3Host.saves.dismiss?.();
            if (mapped === 'CLR') { rop3Session.hudKey(-16); verdict = 'hud:-16:gamemenu'; }
          } else {
            verdict = `quicksave:${rop3Host.saves.handleKey(mapped)?.step ?? 'none'}`;
          }
        }
        else if (snap.wait === 'gameover') { ensureRoP3GameOverMount(); verdict = rop3Host.gameover.handleKey(mapped); }
        else if (snap.wait === 'credits') { ensureRoP3CreditsMount(); verdict = rop3Host.credits.handleKey(mapped); }
        else if (snap.wait === 'minigame' || rop3Mini) {
          // The mounted minigame owns the native key path
          // (MiniGame_KeyPressed @0x7d720): raw keypad codes — the INTRO /
          // RESULT popup gate (OK/CLR) and each family's own CLR arm ride on
          // these. Native has no quit button; none is wired here.
          if (!rop3Mini) mountRoP3Minigame();
          const mgKey = rop3Mini ? rop3MiniKeyForEvent(event) : null;
          if (mgKey === null) return;
          const out = rop3MiniStep({ type: 'key', key: mgKey });
          event.preventDefault();
          event.stopPropagation();
          canvas.dataset.rop3SoftkeyTap = `key:${String(event.key)}:minigame${out === 'loader' ? ':loading' : ''}`;
          return;
        }
        else if (rop3Shell.menu || rop3Shell.leaf) verdict = rop3Host.menu.handleKey(mapped);
        // [p3-G3] keyboard-dead-in-dialogue-waits: the EventMgr_KeyPressed
        // @0x4964c legs the port never wired — dialogue OK pages/closes, the
        // select up/down pair moves the cursor, select OK commits the CURSOR
        // row, select CANCEL(-16) opens the GameMenu over the parked select
        // (@0x49804), popup OK releases. The pump no longer eats the wait
        // first, so these keys are the live path. The VM mutation is
        // synchronous; the repaint rides a `void` continuation (a keydown
        // handler must never await before preventDefault — RoP2 mount
        // parity: its idle-OK leg @16218 dispatches `void rop2IdlePressOk()`).
        else if (snap.wait === 'dialogue' || snap.wait === 'select' || snap.wait === 'popup' || snap.wait === 'closeUp'
          || rop3.session?._popupRetirePending === true || rop3.session?._dialogueRetirePending === true
          || rop3.session?.popupAckedThisFrame?.() === true || (rop3.session?.funcQueue?.length ?? 0) > 0) {
          verdict = rop3WaitKeySync(snap, mapped);
        }
        // [p3-G3] room-idle-keyboard-inert: GameFrame_KeyProc @0x50ed8 over
        // the idle room — direction pair -> Cursor_moveAndCheck @0x36c3c 5 px
        // steps (@0x36d4c moveY(-5) UP / @0x36cc4 moveY(+5) DOWN / @0x36d90
        // moveX(-5) LEFT / @0x36d08 moveX(+5) RIGHT — browser digits keep
        // the host convention: 2 = DOWN, 8 = UP), OK -> Cursor_pressOkKey
        // @0x35afc (edge wins over the latched hotspot), CLR -> -16 arm.
        else if (snap.wait === null) {
          verdict = rop3RoomIdleKeySync(mapped, key);
        }
      } catch (error) {
        canvas.dataset.rop3HostError = String(error?.message ?? error);
        return;
      }
      if (verdict === null || verdict === undefined) return;
      event.preventDefault();
      event.stopPropagation();
      canvas.dataset.rop3SoftkeyTap = `key:${mapped}:${verdict}`;
    }, captureOpts);
    // Release-family hold (slots 8/9): the gauge gains while OK is HELD
    // (MiniGame_KeyReleased @0x78ce8 clears the stamp; the press half is
    // MainFrame_setTouchPointTime @0x6e3b8 in the tap leg; the release half here
    // and in rop3DeliverTouchUp is setTouchReleaseTime @0x6e32c). Key-up and
    // pointer-up both release the hold; other families ignore keyup edges entirely.
    document.addEventListener('keyup', (event) => {
      if (!gate.isCurrent(token)) return;
      if (typeof rop3NativeFaulted !== 'undefined' && rop3NativeFaulted) return;
      // v6 lambda188 (@0x3cea8): a hidden key UP is dropped, never delivered.
      if (!rop3InputLive()) return;
      const loaderPending = typeof rop3PendingMainMenuHandoff === 'string' && rop3PendingMainMenuHandoff.length > 0;
      if (loaderPending) return; // LoadFrame MainFrame_NullKey owns the edge
      const k = event.key;
      const isMapped = k === 'Escape' || k === 'Backspace' || k === 'Enter' || k === ' '
        || k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight'
        || k === '*' || k === '#' || (typeof k === 'string' && k.length === 1 && k >= '0' && k <= '9');
      if (!isMapped) return;
      if (rop3Mini) {
        const mgKey = rop3MiniKeyForEvent(event);
        if (mgKey === null) return;
        rop3MiniStep({ type: 'keyup', key: mgKey }); // MiniGame_KeyReleased @0x78ce8 (every slot)
        return;
      }
      if (typeof rop3Shell !== 'undefined' && rop3Shell?.collection) {
        rop3CollKeyRelease();
        return;
      }
      if (typeof rop3Shell !== 'undefined' && rop3Shell?.leaf?.nb) {
        const view = rop3Shell.leaf.nb.view;
        // ORIGINAL-BUG P3-S12-R2-09: CharMenu_OnMsgOpen @0x34064, CharInfoMenu @0x32a58,
        // CharDscMenu @0x3214c and GameMenu_OnMsgOpen @0x591d8 install MainFrame_NullKey
        // as the key-release callback, while KeywordMenu @0x6ca10 and TimeLine @0x54f54
        // install active KeyReleased callbacks. Releasing a key under char/sys owners leaves
        // the shared native _iKeyCode latch intact.
        if (view === 'keyword' || view === 'keyworddsc' || view === 'timeline') {
          rop3NbKeyRelease(); // KeywordMenu_KeyReleased @0x6b7ec / TimeLine_KeyReleased @0x53f2c
        }
        (() => { if (typeof clearRop3NotebookHold === 'function') clearRop3NotebookHold(); })();
        return;
      }
      (() => { if (typeof clearRop3NotebookHold === 'function') clearRop3NotebookHold(); })();
      let snap = null;
      try { snap = rop3.session?.snapshot?.(); } catch { /* idle key release only */ }
      if ((typeof rop3GameStarted === 'undefined' || rop3GameStarted)
        && (typeof rop3Shell === 'undefined' || (!rop3Shell?.menu && !rop3Shell?.leaf))
        && (snap === null || snap === undefined || snap.wait === null || snap.wait === undefined)) {
        try { rop3.session?.world3KeyUp?.(); } catch { /* idle key release only */ } // GameFrame_KeyReleased @0x511fc clears the one latch
      }
    }, listenerOpts);
    canvas.addEventListener('pointerup', (event) => {
      // Only a TRACKED touch is a release (v6 197 gate): a bare/foreign UP
      // must never clear the keyboard-created GameFrame latch.
      rop3ReleaseTrackedTouchHold(event);
    }, listenerOpts);
    // v6 ACTION_CANCEL (mid 181 @0x3cad0): a tracked touch answers with a
    // release exactly like a lift; an untracked cancel is silent.
    canvas.addEventListener('pointercancel', () => {
      rop3ReleaseTrackedTouchHold();
    }, listenerOpts);

    // ------------------------------- mount order -----------------------------
    // saves -> audio -> menu/HUD (surface adapters) -> title (last: its mount
    // publishes the title phase and drives the title BGM).
    rop3Host.saves.mount();
    rop3Host.audio.mount();
    // MainFrame_Initialize @0x6e700: GameData_loadOptData before any frame —
    // the "o_g" cells reach the audio adapter before the title BGM starts.
    try { rop3OptionCells(); } catch (error) { canvas.dataset.rop3SaveError = String(error?.message ?? error); }
    rop3Host.menu.mount();
    rop3Host.hud.mount();
    rop3Host.front.mount();
    rop3Host.title.mount();
    void ensureRoP3HostArt().catch((error) => {
      canvas.dataset.rop3HostArtError = String(error?.message ?? error);
    });
    // [p3-G3] no-hide-show-lifecycle-pack3: pack 3's OWN lifecycle owner, the
    // same shape pack 2 got in 987f39d (src/ui/rop2/host/audio.js suspend/
    // resume + the pump freeze). The native GameFrame_HideNotify @0x50180 runs
    // SM_StopSound @0x8a438 + PlaytimePause/RTimerPause/TimerPause(1);
    // GameFrame_ShowNotify @0x50154 runs SM_PlayBg(1) @0x8a564 + the unpause
    // trio + ResumeSound @0x8a1ac. Event/menu owners install the sound-only
    // SM pair @0x6e568/@0x6e534 instead. Pack 3 registers its own set, gated
    // on this boot's token.
    function rop3OnAppHide() {
      if (!gate.isCurrent(token) || rop3AppHidden) return;
      if (typeof rop3PumpRaf !== 'undefined' && rop3PumpRaf) {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rop3PumpRaf);
        rop3PumpRaf = 0;
      }
      // v6 app FIFO (mid 198 @0x3d1a4): tracked touch UPs flush BEFORE the
      // pause effects. A key-only hold is NOT flushed (v6 synthesizes no
      // key UP on pause; the guest hold survives the suspend).
      try { rop3HostBoundary?.flush(); } catch { /* hide boundary never fails */ }
      // onPauseApp @0x84e18 -> MainFrame_HideNotify @0x6e5f4: the active
      // element's hide callback runs BEFORE the timer stop. For the NetMenu
      // that is NetMenu_HideNotify @0x80ccc -> Network_Error @0x7f740: a
      // pending rank request is cancelled (state 2, Close) and its deferred
      // answer can no longer be accepted.
      try { rop3Host.front.hideNotify?.(); } catch { /* adapter best-effort */ }
      rop3AppHidden = true;
      if (typeof rop3ResumePending !== 'undefined') rop3ResumePending = false;
      if (typeof rop3 !== 'undefined' && rop3.session) rop3.session._hostPumpDeadline = 0; // disarmed until the next visible frame
      // GameFrame_HideNotify @0x5018c-0x5019c banks and pauses playtime/R/Timer
      // at hide. The installed event/menu SM pair leaves their anchors alone.
      const hideNow = typeof rop3WallNow === 'function' ? rop3WallNow() : 0;
      const prevPumpWall = typeof rop3PumpWallLastMs === 'number' ? rop3PumpWallLastMs : 0;
      const hideTail = (() => (typeof clampRoP3ClockDelta === 'function' ? clampRoP3ClockDelta((prevPumpWall && hideNow) ? hideNow - prevPumpWall : 0, typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null) : ((prevPumpWall && hideNow) ? hideNow - prevPumpWall : 0)))();
      const pendRoom = typeof rop3RoomWallPendingMs === 'number' && Number.isFinite(rop3RoomWallPendingMs) ? rop3RoomWallPendingMs : 0;
      const particleTail = pendRoom + hideTail;
      if (typeof rop3HiddenWallMs === 'number') rop3HiddenWallMs = hideNow;
      (() => { if (typeof handleRoP3AppHideClocks === 'function') handleRoP3AppHideClocks(); })();
      if (rop3GameStarted) {
        if (typeof rop3Mini !== 'undefined' && rop3Mini && rop3Mini.loading === true) {
          // ORIGINAL-BUG P3-S02-R2-01: LoadFrame uses MainFrame_Null as lifecycle callbacks, leaving playtime running while hidden.
          // LoadFrame_SetElementFunc @0x6d6f4 installs MainFrame_Null for both
          // lifecycle callbacks (@0x6d71c/@0x6d728), so nothing pauses or
          // re-anchors the inherited running clocks. Keep the unsampled
          // input-to-hide tail with the playtime clock (S18-09).
          rop3Mini.loaderHidden = true;
          if (hideTail !== 0) {
            rop3PlayWallPendingMs = (typeof rop3PlayWallPendingMs === 'number' && Number.isFinite(rop3PlayWallPendingMs) ? rop3PlayWallPendingMs : 0) + hideTail;
          }
          // The native loader runs on the frame timer, which the hide stops, so
          // it can never finish while hidden; the port's art promise can. The
          // show must still follow the hide-time owner (the loader's empty
          // callbacks), not the owner the async completion left behind.
          rop3Mini.hiddenLoaderOwner = true;
        } else {
          // EventMgr_OnMsgEvent @0x41f54 installs sound-only MainFrame_GameHideNotifySM @0x6e568 /
          // GameShowNotifySM @0x6e534 (0x41f8c/0x41f9c); EventMgr_ShowNotify @0x42924 and
          // HideNotify @0x42958 are dead code. EventMgr, GameMenu, leaf and quick-save notice
          // owners keep chapter/R clocks paused and leave running wall clocks alone.
          const isMenuOwner = (typeof rop3Shell !== 'undefined' && rop3Shell !== null)
            && (rop3Shell.menu !== null || rop3Shell.leaf !== null || (typeof rop3Host !== 'undefined' && !!rop3Host.saves?.quickSavePopup));
          let isGameFrameOwner = false;
          try {
            const sess = rop3?.session;
            if (sess) {
              const qLen = Array.isArray(sess.funcQueue) ? sess.funcQueue.length : 0;
              // EventMgr_tickEvent @0x4bf6c-0x4bf80 retains ownership even
              // after the queue drains while a moving-camera tail is busy.
              isGameFrameOwner = sess.wait === null && qLen === 0 && sess.skipping !== true;
            }
          } catch { /* best-effort */ }

          const isSoundOnlyOwner = isMenuOwner || ((typeof rop3Mini === 'undefined' || !rop3Mini) && !isGameFrameOwner);
          if (particleTail !== 0) {
            try { rop3.session.advanceParticleClock(particleTail); } catch { /* best-effort */ }
          }
          if (isSoundOnlyOwner) {
            // ORIGINAL-BUG P3-S02-05: EventMgr_OnMsgEvent @0x41fb4 installs audio-only MainFrame_GameHideNotifySM/ShowNotifySM (@0x6e568/@0x6e534), leaving a timed choice deadline running while hidden.
            // ORIGINAL-BUG P3-S06-26: QuickMenu_OnMsgOpen @0x89e88 and MiniMap_OnMsgOpen @0x86e5c install audio-only MainFrame_GameHideNotifySM @0x6e568 without PlaytimePause(1), leaving playtime counting while hidden.
            // Keep the unsampled tail with each pending wall interval; show
            // consumes it without running an extra event/render frame.
            rop3RoomWallPendingMs = pendRoom + hideTail;
            rop3PlayWallPendingMs = (typeof rop3PlayWallPendingMs === 'number' && Number.isFinite(rop3PlayWallPendingMs) ? rop3PlayWallPendingMs : 0) + hideTail;
          } else {
            // GameFrame owner or MiniGame owner (GameFrame_HideNotify @0x50180):
            if (typeof rop3Mini !== 'undefined' && rop3Mini && hideTail !== 0) {
              rop3Mini.wallPendingMs = (Number.isFinite(rop3Mini.wallPendingMs) ? rop3Mini.wallPendingMs : 0) + hideTail;
            }
            try { (typeof rop3Session !== 'undefined' ? rop3Session : rop3?.session)?.pauseRoP3Timers(true, { lifecycle: true }); } catch { /* best-effort */ }
          }
        }
      } else {
        if (typeof rop3PumpWallLastMs === 'number') rop3PumpWallLastMs = hideNow;
        if (typeof rop3PumpPerfLastMs === 'number') rop3PumpPerfLastMs = 0;
      }
      try { rop3Host.audio.suspend(); } catch { /* adapter best-effort */ }
      canvas.dataset.rop3Hidden = '1';
    }
    function rop3OnAppShow() {
      if (!gate.isCurrent(token) || !rop3AppHidden) return;
      rop3AppHidden = false;
      if (typeof rop3ResumePending !== 'undefined') rop3ResumePending = true;
      if (typeof rop3ShowRoomAnchorMs !== 'undefined') {
        rop3ShowRoomAnchorMs = typeof rop3MonotonicNow === 'function' ? rop3MonotonicNow() : (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());
      }
      if (typeof rop3Mini !== 'undefined' && rop3Mini !== null) {
        const roomPendMs = Number.isFinite(rop3RoomWallPendingMs)
          ? rop3RoomWallPendingMs : (Number.isFinite(rop3RoomWallFracMs) ? rop3RoomWallFracMs : 0);
        const preShowMs = Math.floor(roomPendMs);
        rop3RoomWallPendingMs = undefined;
        rop3RoomWallFracMs = 0;
        if (preShowMs > 0) {
          try { rop3.session?.bankRoP3Timers?.(preShowMs); } catch { /* clock owner */ }
        }
      }
      const hasWall = typeof rop3WallNow === 'function';
      const wallShowNow = hasWall ? rop3WallNow() : 0;
      const hiddenStart = typeof rop3HiddenWallMs === 'number' ? rop3HiddenWallMs : 0;
      const hiddenGap = (() => (typeof clampRoP3ClockDelta === 'function' ? clampRoP3ClockDelta(hasWall && hiddenStart ? wallShowNow - hiddenStart : 0, typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null) : (hasWall && hiddenStart ? wallShowNow - hiddenStart : 0)))();
      if (typeof rop3HiddenWallMs === 'number') rop3HiddenWallMs = 0;
      if (typeof rop3PumpWallLastMs === 'number') rop3PumpWallLastMs = wallShowNow; // each owner accounts for its hidden interval below
      if (typeof rop3PumpPerfLastMs === 'number') rop3PumpPerfLastMs = 0;
      rop3PumpLastTs = 0; // re-anchor: the hidden gap is never charged
      // [P3-S21-12] MainFrame_ShowNotify @0x6e5b4 show callback then @0x6e5c4 MyTimer_setTimer
      // -> @0x7ea1c mov r2,#10 -> @0x7ea2c MC_knlStartTimer arms the initial 10 ms timer
      // -> @0x7ea38 b MyTimer_setFrameRateMenu @0x7e934 = 20 fps. The kernel
      // admission @0x9a8e8/@0x9a8f4 compares that deadline on the WALL clock
      // (@0x9a7e4 MIDASKernelManager::currentTime), so the arm uses it too.
      const showNow = hasWall
        ? wallShowNow
        : (typeof rop3MonotonicNow === 'function' ? rop3MonotonicNow() : (globalThis.performance?.now?.() ?? Date.now()));
      if (typeof rop3 !== 'undefined' && rop3.session) rop3.session._hostPumpDeadline = showNow + 10;
      const hostObj = typeof rop3Host !== 'undefined' ? rop3Host : null;
      // ORIGINAL-BUG P3-S21-11: resume overwrites the player's game speed with 20 fps
      rop3FramePeriodMs = hostObj?.showFramePeriodMs?.() ?? 50;
      canvas.dataset.rop3FramePeriod = String(rop3FramePeriodMs);
      if (rop3GameStarted) {
        const loaderOwnsShow = typeof rop3Mini !== 'undefined' && rop3Mini
          && (rop3Mini.loading === true || rop3Mini.hiddenLoaderOwner === true || rop3Mini.loaderHidden === true);
        if (typeof rop3Mini !== 'undefined' && rop3Mini) {
          rop3Mini.hiddenLoaderOwner = false;
          rop3Mini.loaderHidden = false;
        }
        if (loaderOwnsShow) {
          // LoadFrame_SetElementFunc @0x6d6f4 installs MainFrame_Null for both
          // callbacks (@0x6d71c/@0x6d728): the loader owns the frame but no
          // clock is paused or re-anchored, so an inherited running playtime
          // clock keeps the whole hidden interval.
          // ORIGINAL-BUG P3-S02-R2-01: LoadFrame uses MainFrame_Null as lifecycle callbacks, leaving playtime running while hidden.
          // ORIGINAL-BUG P3-S18-R2-09: the original counts playtime through a hidden minigame loader because the LoadFrame callbacks are empty, so the hidden interval is never dropped.
          if (hasWall && hiddenGap !== 0) {
            rop3PlayWallPendingMs = (typeof rop3PlayWallPendingMs === 'number' && Number.isFinite(rop3PlayWallPendingMs) ? rop3PlayWallPendingMs : 0) + hiddenGap;
          }
        } else {
          const isMenuOwner = (typeof rop3Shell !== 'undefined' && rop3Shell !== null)
            && (rop3Shell.menu !== null || rop3Shell.leaf !== null || !!hostObj?.saves?.quickSavePopup);
          let isGameFrameOwner = false;
          try {
            const sess = rop3?.session;
            if (sess) {
              const qLen = Array.isArray(sess.funcQueue) ? sess.funcQueue.length : 0;
              isGameFrameOwner = sess.wait === null && qLen === 0 && sess.skipping !== true;
            }
          } catch { /* best-effort */ }

          const isSoundOnlyOwner = isMenuOwner || ((typeof rop3Mini === 'undefined' || !rop3Mini) && !isGameFrameOwner);
          try { rop3.session.advanceParticleClock(hiddenGap); } catch { /* best-effort */ }
          if (isSoundOnlyOwner) {
            // MainFrame_GameShowNotifySM @0x6e534 (sound only):
            // ORIGINAL-BUG P3-S18-02: event/menu notifications leave running playtime and STimer counting while hidden.
            const selectGap = hiddenGap + (typeof rop3RoomWallPendingMs === 'number' && Number.isFinite(rop3RoomWallPendingMs) ? rop3RoomWallPendingMs : 0);
            const playGap = hiddenGap + (typeof rop3PlayWallPendingMs === 'number' && Number.isFinite(rop3PlayWallPendingMs) ? rop3PlayWallPendingMs : 0);
            if (hasWall) {
              // Particles already consumed the room pending at hide; consume it
              // for STimer too so the next frame cannot charge it a second time.
              rop3RoomWallPendingMs = undefined;
              rop3RoomWallFracMs = 0;
              rop3PlayWallPendingMs = 0;
            }
            try { playtimeAdvanceRoP3(rop3PlayClock, playGap, (() => (typeof rop3PatchPolicy !== 'undefined' ? rop3PatchPolicy : null))()); } catch { /* expected: playtime clock optional */ }
            try { rop3.session.advanceSelectTimer?.(selectGap); } catch { /* expected: select timer optional */ }
          } else {
            // GameFrame owner or MiniGame owner (GameFrame_ShowNotify @0x50154):
            // MiniGame_SetElementFunc @0x7d3a8 installs GameFrame_HideNotify/ShowNotify,
            // never MiniGame_TimerPause: ctx clock keeps its wall anchor and spends the hidden time.
            // ORIGINAL-BUG P3-S18-01: room clocks freeze while hidden but minigame deadline keeps running.
            if (typeof rop3Mini !== 'undefined' && rop3Mini) {
              rop3Mini.wallPendingMs = (Number.isFinite(rop3Mini.wallPendingMs) ? rop3Mini.wallPendingMs : 0) + hiddenGap;
            }
            // ORIGINAL-BUG P3-S13-07: GameFrame_ShowNotify @0x50154 unconditionally unpauses chapter and R clocks on resume, even while a minigame popup is displayed.
            (() => { const s = typeof rop3Session !== 'undefined' ? rop3Session : rop3?.session; if (typeof resumeShowRoomTimersIfAllowed === 'function') resumeShowRoomTimersIfAllowed(s); else { try { s?.pauseRoP3Timers(false); } catch { /* expected: session pause seam optional */ } } })();
            try { playtimePauseRoP3(rop3PlayClock, rop3.session.game, 0); } catch { /* expected: playtime clock optional */ }
          }
        }
      }
      (() => { if (typeof handleRoP3AppShowClocks === 'function') handleRoP3AppShowClocks(hiddenGap); })();
      // MainFrame_ShowNotify @0x6e594 calls the installed element show callback:
      // - CharMenu_OnMsgOpen @0x340e4 installs MainFrame_ShowNotifySM @0x6e560 (unconditional SM_PlayBg(1))
      // - LoadFrame_SetElementFunc @0x6d728 installs MainFrame_Null @0x6dad8 (bx lr)
      // - Title_ShowNotify @0x3f970: clears MainFrame+4 (strb 0, [r0, #4]), re-arming Title_Render pre-draw SM_PlayBg
      // - Other owners install MainFrame_GameShowNotifySM @0x6e534 (SM_PlayBg(1) only if _bInGame != 0)
      // ORIGINAL-BUG P3-S08-15: out-of-game Help/Options resume stays silent.
      // ORIGINAL-BUG P3-S12-R2-07: CharMenu_OnMsgOpen @0x34064 installs unconditional MainFrame_ShowNotifySM (@0x6e560 -> SM_PlayBg(1)), resurrecting title BGM outside gameplay.
      if (!rop3GameStarted && (hostObj?.title?.status?.()?.phase === 'title' || canvas?.dataset?.rop3State === 'title')) {
        try { rop3?.titleShowNotify?.(); } catch { /* expected: title show callback optional */ }
      }
      const isCharMenu = typeof rop3Shell !== 'undefined' && (rop3Shell?.collection?.view === 'CharMenu' || rop3Shell?.leaf?.kind === 'char' || rop3Shell?.leaf?.view === 'char');
      const isMinigameLoading = typeof rop3Mini !== 'undefined' && rop3Mini?.loading === true;
      let defaultShowCallback = rop3GameStarted ? 'gamesm' : 'null';
      if (isCharMenu) defaultShowCallback = 'sm'; if (isMinigameLoading) defaultShowCallback = 'null';
      const showCallback = hostObj?.showAudioCallback?.(isMinigameLoading, isCharMenu) ?? defaultShowCallback;
      try { hostObj.audio.resume({ inGame: rop3GameStarted, callback: showCallback }); } catch { /* expected: audio adapter optional */ }
      canvas.dataset.rop3Hidden = '0';
      if (typeof rop3Pump === 'function' && typeof requestAnimationFrame === 'function'
        && !(typeof rop3NativeFaulted !== 'undefined' && rop3NativeFaulted)
        && (typeof rop3PumpRaf === 'undefined' || !rop3PumpRaf)) {
        const nextRaf = requestAnimationFrame(rop3Pump);
        if (typeof rop3PumpRaf !== 'undefined') rop3PumpRaf = nextRaf || 0;
      }
    }
    function rop3VisibilityRoute() {
      if (typeof document === 'undefined' || document.hidden) rop3OnAppHide();
      else rop3OnAppShow();
    }
    for (const [evt, fn] of [
      ['visibilitychange', rop3VisibilityRoute],
      ['pagehide', rop3OnAppHide],
      ['pageshow', rop3OnAppShow],
    ]) {
      try { document.addEventListener(evt, fn, listenerOpts); } catch { /* non-DOM harness */ }
    }
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      try {
        window.addEventListener('blur', () => {
          if (shouldSkipVisibleBlurForFocusLoss()) return;
          rop3OnAppHide();
        }, listenerOpts);
        window.addEventListener('focus', rop3OnAppShow, listenerOpts);
        window.addEventListener('pagehide', rop3OnAppHide, listenerOpts);
        window.addEventListener('pageshow', rop3OnAppShow, listenerOpts);
      } catch { /* non-DOM harness */ }
    }

    rop3HostBoundary = bindPackHostInput(rop3Gesture, rop3InputLive, eventLogicalPoint, rop3DeliverTouchUp);
    host._rop3Dispose = () => {
      if (typeof rop3PumpRaf !== 'undefined' && rop3PumpRaf) {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rop3PumpRaf);
        rop3PumpRaf = 0;
      }
      try { sessionAbort?.abort(); } catch { /* abort best-effort */ }
      try { rop3HostBoundary?.dispose?.(); } catch { /* boundary dispose */ }
      try { rop3Host?.audio?.unmount?.(); } catch { /* audio unmount */ }
      try { rop3SpriteDefCache.clear(); } catch { /* cache clear */ }
      rop3WorldObjCache = null;
      rop3HostArt = null;
      rop3HostArtPromise = null;
      rop3StimerArt = null;
      try { rop3?.dispose?.(); } catch { /* boot dispose */ }
      try { rop3Display?.dispose?.(); } catch { /* display dispose */ }
      try { renderer.clearCache?.(); } catch { /* renderer clear */ }
    };
    // [P3-S21-12] MyTimer_setTimer @0x7e9ec arms the initial 10 ms timer (@0x7ea1c/@0x7ea2c)
    // in the same wall domain timerLoop @0x9a7c0 compares against (S18-02).
    if (typeof rop3 !== 'undefined' && rop3.session) {
      rop3.session._hostPumpDeadline = (typeof rop3WallNow === 'function' ? rop3WallNow() : Date.now()) + 10;
    }
    rop3PumpRaf = requestAnimationFrame(rop3Pump) || 0;
  } catch (error) {
    try { sessionAbort?.abort(); } catch { /* abort best-effort */ }
    if (startBtn) startBtn.disabled = true;
    reportError(error, token);
  }
}

export { startRoP3 };

export async function bootPack3(options = {}) {
  const host = options.shell ?? createHostShell({
    pack: ROP3_PACK,
    search: options.search ?? (typeof location !== 'undefined' ? location.search : ''),
    setDataPack: false,
  });
  await startRoP3(host, options);
  return host;
}

export const ROP3_PLUGIN = createPackPlugin({
  descriptor: ROP3_DESCRIPTOR,
  create(ports, options = {}) {
    let hostHandle = null;
    let disposed = false;
    return {
      async boot() {
        if (disposed) return;
        hostHandle = await bootPack3(options);
      },
      step() {},
      paint() {},
      handleInput() {},
      onLifecycle() {},
      getSnapshot() {
        return { pack: ROP3_DESCRIPTOR.id, state: disposed ? 'disposed' : 'active', ports: Boolean(ports) };
      },
      dispose() {
        disposed = true;
        try { hostHandle?._rop3Dispose?.(); } catch { /* best-effort */ }
        hostHandle = null;
      },
    };
  },
});

export default ROP3_PLUGIN;

function rop3SeedNetSurveyAnswers(host) {
  if (!host?.net?.globals || typeof host.saves?.loadCashData !== 'function') return;
  try {
    host.net.globals.svAnswers = [...host.saves.loadCashData().svAnswers];
  } catch {
    /* expected: uninitialized or mocked save storage keeps default survey answers */
  }
}

function rop3ExitSession({ canvas, rop3Host, stopPump }) {
  canvas.dataset.rop3Exit = '27';
  try {
    rop3Host?.audio?.handle?.({ type: 'title', phase: 'exit' });
    rop3Host?.audio?.unmount?.();
  } catch { /* expected: audio teardown is best-effort during exit */ }
  try {
    rop3Host?.title?.unmount?.();
  } catch { /* expected: title unmount is best-effort during exit */ }
  stopPump?.();
  navigateToPackSelector();
}
