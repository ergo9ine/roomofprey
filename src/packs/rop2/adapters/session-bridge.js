// @ts-check
/**
 * Pack-2 host session bridge.
 *
 * Builds the single host-side session seam (`rop2Session`), the adapter
 * host-context bag (`hostCtx`), the adapter set (`rop2Host`) and the pre-game
 * collection-hub singleton, then publishes the bridge API on the shared host
 * context `c`. Extracted from `src/packs/rop2/index.js` lines 416-811/905 and
 * preserves every ARM `@ 0x...` provenance comment and dataset key.
 */

import { navigateToPackSelector } from '../../../runtime/shell.js';
import { siteBaseFromUrl } from '../../../resources/assets.js';
import {
  getRoP2FrameSliceMs,
  installRoP2DefaultFrameRate,
  installRoP2MenuFrameRate,
  installRoP2NetFrameRate,
  setRoP2NetworkCadence,
} from '../domain/cadence.js';
import { createBitmapFont } from '../../../platform/classic/font.js';
import { ROP2_MENU_BANKS } from '../presentation/render/menu.js';
import { parseSpriteRecord } from '../presentation/render/sprite.js';
import { drawRoP2Page, layoutRoP2Text } from '../presentation/render/text.js';
import { ROP2_SUBTITLE_PHASE } from '../presentation/render/title.js';
import {
  createRoP2CollectionHubAdapter,
  createRoP2HostAdapters,
  makeFrameClock,
  resolveRoP2InstalledElementOwner,
} from './ui/index.js';
import { projectRoP2RunRecord } from './ui/saves.js';
import { rop2TakeTouchPoint } from '../presentation/ui/key-latch.js';
import {
  activateRop2TitleConfirm,
  clampRop2NegativeWallDelta,
  purchaseRop2TitleItem,
  readRop2WallMs,
} from './state.js';

const ROP2_TITLE_SUBMENU_PHASES = Object.freeze(['start', 'confirm', 'resreq', 'help', 'net', 'cash', 'quit']);

/**
 * @param {any} canvas
 * @returns {{ lcdW: number, lcdH: number }}
 */
function liveRop2Lcd(canvas) {
  return {
    lcdW: Number.isInteger(canvas?.width) && canvas.width > 0 ? canvas.width : 240,
    lcdH: Number.isInteger(canvas?.height) && canvas.height > 0 ? canvas.height : 400,
  };
}

/**
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
function rop2VmFnOf(c, name) {
  const fn = c.rop2.session?.[name];
  if (typeof fn !== 'function') {
    throw new Error(`rop2 host seam MISSING: session.${name} (the vm-rop2/boot refactor has not exposed it)`);
  }
  return fn;
}

/**
 * @param {any} c
 * @returns {number}
 */
function readRop2ClockAnchor(c) {
  if (c.rop2.chapterClockSampleAt > 0) return c.rop2.chapterClockSampleAt;
  if (c.rop2.gameplayResumeAt > 0) return c.rop2.gameplayResumeAt;
  return c.rop2.lastClockSampleAt > 0 ? c.rop2.lastClockSampleAt : 0;
}

/**
 * Host element owner resolution (OptMenu/GameMenu/MiniGame/LoadFrame/...).
 * @param {any} c
 * @returns {string | null}
 */
export function rop2InstalledElementOwner(c) {
  return resolveRoP2InstalledElementOwner(/** @type {any} */ ({
    rop2GameStarted: c.state.session.gameStarted,
    rop2Menu: c.state.menu.active,
    rop2OptOverlay: c.state.menu.optOverlay,
    rop2Qm: c.state.qm.active,
    rop2Mini: c.state.mini.active,
    rop2CollectionHub: c.state.session.collectionHub,
    rop2Title: c.state.session.host?.title ?? null,
    rop2PendingLoadWhat3: Boolean(c.state.session.host?.pendingLoadWhat3),
    rop2PendingLoadWhat5: Boolean(c.state.session.host?.pendingLoadWhat5),
    session: c.rop2.session,
  }));
}

/**
 * KeywordDscMenu_loadKeywordImg @ 0x593b8 (GM_LoadImage ic/IMG_CU_%02d): a
 * cached image, a pending promise, or null while it loads / is absent.
 * @param {any} c
 * @param {number} idx
 * @returns {any}
 */
export function rop2HubKwImage(c, idx) {
  const cache = c.state.art.hubKwImages;
  if (cache.has(idx)) return cache.get(idx);
  const manifest = c.rop2.pack2?.manifest;
  const rec = manifest?.recordByName.get(`ic/IMG_CU_${String(idx).padStart(2, '0')}`);
  const image = rec ? manifest.imageById.get((rec.imageIds ?? [])[0]) : null;
  if (!image) {
    cache.set(idx, null);
    return null;
  }
  const pending = Promise.resolve(c.renderer.loadImage(image.src, image.format)).then(
    (img) => {
      const resolved = img ?? null;
      cache.set(idx, resolved);
      return resolved;
    },
    () => {
      cache.delete(idx);
      return null;
    },
  );
  cache.set(idx, pending);
  return pending;
}

/**
 * Open the out-of-game Collection hub (StartMenu row 3 -> Collection).
 * Total: never throws into the input path.
 * @param {any} c
 * @returns {void}
 */
export function openRop2CollectionHub(c) {
  rop2TakeTouchPoint(c.state.input.keyLatch);
  try {
    c.recoverRop2PendingProfile?.();
    // MenuFrame_selectMainMenu case 3 @ 0x63908: if _isMustRead, runs GameData_LoadForMainMenu @ 0x40df4
    c.state.session.host.saves.reloadTitleRun(c.rop2.session);
    c.state.session.collectionHub.mount();
  } catch (/** @type {any} */ error) {
    try { c.canvas.dataset.rop2CollectionError = String(error?.message ?? error); } catch { /* expected: detached node */ }
  }
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {void}
 */
function publishRop2WaitState(c, snap) {
  const d = c.canvas.dataset;
  if (snap.error) { d.rop2State = 'blocked'; return; }
  // 'idle' means the WORLD owner holds the frame: the EventMgr released the
  // wait AND no script is queued (EventMgr_tickEvent @ 0x3fa3c keeps the owner
  // BUSY over the screenFx finish frame — RP7). Pump-owned frames with
  // wait===null (selectRetiredThisFrame or queued scripts) coalesce to
  // 'wait:yield' rather than publishing 'wait:null'.
  if (snap.wait === null && snap.selectRetiredThisFrame !== true && (snap.queue?.length ?? 0) === 0) {
    d.rop2State = 'idle';
    // Read-only live run-bank mirror for the native-canvas ending tests.
    try { d.rop2LiveBank = JSON.stringify(c.rop2.bankView()); } catch { /* expected: observation only */ }
  } else if (snap.wait === 'gameover') d.rop2State = 'gameover';
  else if (snap.wait === 'credits') d.rop2State = 'credits';
  else d.rop2State = `wait:${snap.wait ?? 'yield'}`;
}

/**
 * @param {any} c
 * @returns {any}
 */
function buildRop2RunDigest(c) {
  const bank = c.rop2.bankView();
  return {
    mapId: bank.mapId, room: bank.room, heroChar: bank.heroChar,
    clearCount: bank.clearCount, inventory: bank.inventory,
    events: (bank.events ?? []).slice(0, 24),
    // The eight D-lanes (sweep-gameover-saves §1): the continue case must PROVE
    // the save->continue->re-save cycle preserves them, so the projected
    // record's lane values ride the digest (a rolling npc-bank checksum keeps
    // the dataset small).
    lanes: buildRop2RunDigestLanes(c),
  };
}

/**
 * @param {any} c
 * @returns {any}
 */
function buildRop2RunDigestLanes(c) {
  const r = projectRoP2RunRecord(c.rop2.session);
  return {
    npc: r.npcBytes.reduce(/** @param {any} a @param {any} b */ (a, b) => (a * 31 + b) % 65521, 0),
    kwAccess: [...r.keywordAccessStatus],
    eachMapSitu: [...r.eachMapSituBytes],
    showHero: r.showHero,
    titleIdx: r.mapTitleIdx,
    miniIdx: r.miniMapIdx,
    playTimeMs: r.playTimeMs,
    rankTimeMs: r.rankTimeMs,
  };
}

/**
 * @param {any} c
 * @param {number} mapId
 * @returns {number}
 */
function sceneMusicByteOf(c, mapId) {
  const music = c.rop2.pack2.scenario?.byScene?.get(mapId)?.header?.music;
  return Number.isInteger(music) && music >= 0 && music <= 255 ? music : 255; // 255 = sxtb -1 = silent
}

/**
 * @param {any} c
 * @param {number} mapId
 * @param {boolean} finalLoad
 * @returns {void}
 */
function selectRop2MapMusic(c, mapId, finalLoad) {
  c.state.session.fx.lastMap = mapId;
  if (!Number.isInteger(mapId)) return;
  c.state.session.host.audio.handle({ type: 'map', music: sceneMusicByteOf(c, mapId) });
  // EventMgr_onMsgMapLoaded calls EventMgr_onMsgMapEvent first
  // (@ 0x3fe54 -> _iBgmIdx reassert @ 0x3fe14-0x3fe3c).
  c.state.session.host.audio.handle({ type: 'bgmReassert' });
  const loaded = c.rop2.session.snapshot();
  const eventOwnsMap = (loaded.queue?.length ?? 0) > 0
    || (c.rop2.session.funcQueue?.length ?? 0) > 0;
  if (!finalLoad || !c.state.session.gameStarted || loaded.wait !== null || eventOwnsMap) return;
  // EventMgr_onMsgMapLoaded @ 0x3fe68 installs GameFrame when no map event takes
  // ownership of the freshly loaded room (GameFrame_SetElementFunc @ 0x43304 ->
  // MyTimer_setFrameRateDefault).
  installRoP2DefaultFrameRate();
  c.state.session.host.audio.handle({ type: 'gameFrameSetElement' });
}

/**
 * @param {any[]} effects
 * @param {number} seen
 * @returns {any[]}
 */
function readRop2MapLoads(effects, seen) {
  if (!Array.isArray(effects)) return [];
  return effects.slice(seen).filter((e) => e.type === 'mapLoad' && Number.isInteger(e.targetMapId));
}

/**
 * @param {any} c
 * @param {any} e
 * @returns {void}
 */
function drainRop2AudioEffectEvent(c, e) {
  const audio = c.state.session.host.audio;
  if (e.type === 'popup') audio.handle({ type: 'cue', cue: 'eventPopup' }); // SM_PlayEff(0,0) via the cue table
  else if (e.type === 'bgmStop') audio.handle({ type: 'opcode', opcode: 24 });
  else if (e.type === 'vibrate' && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try { navigator.vibrate(e.ms ?? 500); } catch { /* expected: best-effort vibration */ }
  }
  // Ops 66/67 land as audio events the moment the VM carries the opcode on the
  // param1 effect; until then this leg stays silent (reconciliation list —
  // NEVER guess the opcode off the value).
  else if (e.type === 'param1' && (e.opcode === 66 || e.opcode === 67)) {
    audio.handle({ type: 'opcode', opcode: e.opcode, operand: e.value });
  }
}

/**
 * @param {any} c
 * @returns {void}
 */
function drainRop2AudioEffects(c) {
  const fx = c.rop2.session.effects;
  if (Array.isArray(fx) && fx.length < c.state.session.fx.seen) c.state.session.fx.seen = 0; // a load re-baselined the bank
  const loads = readRop2MapLoads(fx, c.state.session.fx.seen);
  const chainedLoads = loads.length > 1;
  // Keep single-load/save-load drains byte-identical. A chained entry instead
  // selects every header at its own Map_loadMap @ 0x60fe4 effect.
  let selectedInitial = false;
  const mapId = c.state.session.sessionObj.sessionMapId();
  if (!chainedLoads && mapId !== c.state.session.fx.lastMap) {
    selectRop2MapMusic(c, mapId, true);
    selectedInitial = true;
  }
  if (!Array.isArray(fx)) return;
  for (; c.state.session.fx.seen < fx.length; c.state.session.fx.seen += 1) {
    const e = fx[c.state.session.fx.seen];
    if (chainedLoads && e.type === 'mapLoad' && Number.isInteger(e.targetMapId)) {
      selectRop2MapMusic(c, e.targetMapId, e === loads[loads.length - 1]);
    } else if (!chainedLoads && !selectedInitial && e.type === 'mapEnter' && Number.isInteger(e.mapId)) {
      // ORIGINAL-BUG P2-S16-08: MiniGame_ExitMiniGame @ 0x67f40 reloads origin room; Map_loadMap @ 0x60fe4 applies header[4] (255=silent), op66(2) suppressed by cached id
      selectRop2MapMusic(c, e.mapId, true);
      selectedInitial = true;
    } else {
      drainRop2AudioEffectEvent(c, e);
    }
  }
}

/**
 * S16-02: Map_eventSceneInfo @ 0x5de70 selects a scene header ONLY on an actual
 * gameplay map load. Pre-game RAM archive restores and post-ending/quit
 * MenuFrame slices (!rop2GameStarted) never drain or re-select session.mapId.
 * @param {any} c
 * @returns {void}
 */
function drainRop2Audio(c) {
  try {
    if (!c.state.session.gameStarted) return;
    drainRop2AudioEffects(c);
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2AudioDrainError = String(error?.message ?? error);
  }
}

/**
 * @param {any} c
 * @param {string} phase
 * @param {string | undefined} prev
 * @param {any} opts
 * @returns {string | null}
 */
function applyRop2TitlePhaseAudio(c, phase, prev, opts) {
  const audio = c.state.session.host.audio;
  try {
    // Submenu silence (sweep-title-mobile D3 + sweep-audio D-D, ONE behaviour):
    // selectMainMenu @ 0x6389c frees the BGM on EVERY arm (bl res_freeBGMSound
    // @ 0x714dc), so while a submenu (start/confirm/help/net/cash/quit) owns the
    // screen the title chain is SILENT; MenuFrame_OnMsgOpen reloads + Render
    // replays BGM 0 on the return (the existing 'menu' open arm), and the
    // prev-phase guard avoids a double-stop on start<->confirm moves.
    switch (phase) {
      case 'title': audio.handle({ type: 'title', phase: 'enter' }); break;
      case 'title-render': audio.handle({ type: 'title', phase: 'render' }); break;
      case 'title-exit': audio.handle({ type: 'title', phase: 'exit' }); break;
      case 'menu':
        if (prev === 'title') audio.handle({ type: 'title', phase: 'exit' });
        if (!opts?.skipPhaseAudio) audio.handle({ type: 'menu', menu: 'main', phase: 'open' });
        break;
      case 'menu-render': audio.handle({ type: 'menu', menu: 'main', phase: 'render' }); break;
      default:
        if (ROP2_TITLE_SUBMENU_PHASES.includes(String(phase)) && (prev === 'menu' || prev === 'title')) {
          audio.handle({ type: 'title', phase: 'exit' }); // same release path as the exit handoff @ 0x3860c
        } else if (phase === 'exited') {
          audio.handle({ type: 'title', phase: 'exit' });
        }
        break;
    }
    return null;
  } catch (/** @type {any} */ error) {
    return String(error?.message ?? error);
  }
}

/**
 * S18-R4-01: MiniGame_ExitMiniGame @ 0x67ee8 calls TimerPause(1) @ 0x67f28
 * exactly once, and GameFrame_TimerPause @ 0x430c0 returns without a clock read
 * when already paused (@ 0x430dc-@ 0x430e4). rop2MiniStep already banked the
 * exit frame and paused the chapter, so this adapter folds only a genuinely
 * running chapter — never re-banks a paused timer from a stale host anchor.
 * @param {any} c
 * @returns {void}
 */
function foldRop2MinigameChapterClock(c) {
  const t2 = c.rop2.session?.game?.timer2;
  if (!(t2 && t2.loaded && t2.limitMs > 0 && !t2.paused)) return;
  const chapStart = readRop2ClockAnchor(c);
  // ORIGINAL-BUG P2-S18-R4-04: TimerPause banks the signed ftime delta
  // (@ 0x4310c-@ 0x4311c), no clamp to zero
  const chapFracMs = chapStart > 0
    ? clampRop2NegativeWallDelta(readRop2WallMs(c) - chapStart, c.patchPolicy, 'MiniGame_ExitMiniGame:clamp-negative-chapter-delta')
    : 0;
  if (chapFracMs !== 0) {
    try { rop2VmFnOf(c, 'accrueChapterTime').call(c.rop2.session, chapFracMs); } catch { /* expected: best effort */ }
  }
  c.rop2.chapterClockSampleAt = 0;
}

/**
 * @param {any} c
 * @param {any} pack
 * @returns {any}
 */
function resolveRop2MinigameSeam(c, pack) {
  foldRop2MinigameChapterClock(c);
  return rop2VmFnOf(c, 'resolveMinigame').call(c.rop2.session, pack);
}

/**
 * Title actions: start-menu confirms, cash-shop ownership, save info and quit.
 * @param {any} c
 * @returns {any}
 */
function createRop2TitleSeam(c) {
  return {
    // ---- title seam (host-side actions) ----
    /** @param {any} target */ titleActivate(target) {
      if (target === 'confirm:newGame:delete' || target === 'confirm:restart:save') {
        if (c.recoverRop2PendingProfile && !c.recoverRop2PendingProfile()) return false;
        return activateRop2TitleConfirm(target, c.state.session.host.saves, c.patchPolicy);
      }
      if (target === 'confirm:newGame:yes' || target === 'confirm:continue:yes' || target === 'confirm:restart:yes') {
        if (c.recoverRop2PendingProfile && !c.recoverRop2PendingProfile()) return false;
        // S07-04: NewGame_OnMsgOpen @ 0x7503c / Continue_OnMsgOpen @ 0x74f48 /
        // Restart_OnMsgOpen @ 0x74e5c / NewGame_KeyPressed @ 0x755e4 /
        // ResReQ_KeyPressed @ 0x75358 only call LoadFrame_setLoadWhat(3) @ 0x5b598
        // (LoadFrame_SetElementFunc @ 0x5b53c -> MainFrame_NullKey / NullPoint).
        // GameData_LoadGame, MenuFrame_ReleaseRes, GameFrame_PlaytimeStart and
        // the first room/entry event run on the next admitted LoadFrame_Process @ 0x5b6f8.
        if (!c.state.session.gameStarted && c.state.session.host && !c.state.session.host.pendingLoadWhat3) {
          const mode = target === 'confirm:newGame:yes' ? 'new'
            : (target === 'confirm:continue:yes' ? 'continue' : 'restart');
          c.state.session.host.pendingLoadWhat3 = { mode };
          c.canvas.dataset.rop2TitlePhase = 'loadframe';
          rop2TakeTouchPoint(c.state.input.keyLatch);
        }
        return;
      }
      if (String(target).startsWith('confirm:')) return; // ':no' answers stay on the start menu
      // The Collection hub is WIRED (openRoP2CollectionHub mounts the Collection
      // screen over the title canvas); the title-side OptMenu (row 1 ->
      // 'opt-menu') is WIRED below (openRoP2TitleOptions owns input while
      // mounted). help/network/cash-shop/quit are adapter-internal title
      // phases and never reach this seam; anything else is a bug.
      if (target === 'collection') { openRop2CollectionHub(c); return; }
      if (target === 'options') { void c.openRoP2TitleOptions?.(); return; }
      throw new Error(`rop2 host seam MISSING: title action "${String(target)}" has no wired surface`);
    },
    titleHasSave() {
      if (c.recoverRop2PendingProfile && !c.recoverRop2PendingProfile()) return null;
      return c.state.session.host.saves.hasRunSave({ reportReadFailure: true });
    },
    // Item_haveItem @ 0x57178 over the live u8 bag (NetMenu_OnStateMsgOpen
    // @ 0x6c9a8/@ 0x6c9c0 tests 0x82=130 and 0x83=131 for the cash-shop
    // cursor seed). NetMenu_OnStateMsgOpen @ 0x6c988 calls GameData_LoadItemData
    // to load the saved ia bag before testing ownership.
    titleCashOwned() {
      const bag = c.rop2.session?.game?.itemSlots ?? [];
      const has = /** @param {any} id */ (id) => bag.some(/** @param {any} slot */ (slot) => Number.isInteger(slot) && (slot & 0xff) === id);
      return { keywordKey: has(130), profileKey: has(131) };
    },
    // NewGame_Render @ 0x756d8-0x757d8 prints the LoadForMainMenu globals.
    titleSaveInfo() { return c.state.session.host.saves.peekRun?.() ?? null; },
    titleExit(code = 0x1b) {
      // QuitApp_KeyPressed @ 0x63c9c (0x63cd0-0x63ce8): MC_knlExit(27) terminates the pack session
      c.canvas.dataset.rop2Exit = '1';
      c.canvas.dataset.rop2ExitCode = String(code);
      try {
        c.state.session.host.audio.handle({ type: 'title', phase: 'exit' });
      } catch { /* expected: audio exit teardown is best-effort */ }
      c.state.session.host.title.unmount();
      if (c.state.frame.pumpRaf) {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(c.state.frame.pumpRaf);
        c.state.frame.pumpRaf = 0;
      }
      navigateToPackSelector();
    },
  };
}

/**
 * Title phase side effects (audio chain + start-menu RAM reload).
 * @param {any} c
 * @returns {any}
 */
function createRop2TitlePhaseSeam(c) {
  return {
    /** @param {any} phase @param {any} opts */ titleOnPhase(phase, opts) {
      const canvas = c.canvas;
      const prev = canvas.dataset.rop2TitlePhase;
      if (phase !== 'title-exit' && phase !== 'menu-render' && phase !== 'title-render') {
        canvas.dataset.rop2TitlePhase = String(phase);
      }
      if (phase !== 'menu-render' && phase !== 'title-render') rop2TakeTouchPoint(c.state.input.keyLatch);
      const audioError = applyRop2TitlePhaseAudio(c, phase, prev, opts);
      if (audioError) canvas.dataset.rop2AudioDrainError = audioError;
      // S07-01: MenuFrame_OnMsgOpen / Title_SetElementFunc / NetMenu_OnMsgOpen
      // install no MyTimer rate; the live quantum persists across title and
      // menu element changes. 200 ms is installed only by Network_Connect and
      // cleared by Network_Close/Error, routed through networkCadence below.
      if (phase === 'start') {
        // StartMenu_OnMsgOpen @ 0x751b8: while _isMustRead is set the native runs
        // GameData_LoadForMainMenu @ 0x40df4, so title RAM holds the STORED run
        // (+ item state) before Collection_Proc can serialise it at S=4.
        try {
          c.recoverRop2PendingProfile?.();
          c.state.session.host.saves.reloadTitleRun(c.rop2.session);
        } catch (/** @type {any} */ error) {
          canvas.dataset.rop2SaveError = String(error?.message ?? error);
        }
      }
    },
  };
}

/**
 * Select (op64/65) + acquisition popup seam.
 * @param {any} c
 * @returns {any}
 */
function createRop2SelectPopupSeam(c) {
  return {
    // ---- select (op64/65) seam ----
    selectState() {
      if (c.rop2.session.wait !== 'select' || c.rop2.session.select === null) return null;
      const sel = c.rop2.session.select;
      return {
        options: sel.options, selected: sel.selected, closePhase: sel.closePhase,
        // the phase this frame DRAWS — the expiry frame is still open (@ 0x3dc38)
        paintPhase: sel.timeoutFrame === true ? 0 : sel.closePhase,
        timerTotalSec: sel.timerTotalSec, timerElapsedMs: sel.timerElapsedMs,
        displaySeconds: sel.displaySeconds,
        id: sel.id, opcode: sel.opcode,
      };
    },
    /** @param {any} row */ selectMove(row) { rop2VmFnOf(c, 'pickSelectRow').call(c.rop2.session, row); },
    /** @param {any} delta */ selectShift(delta) { rop2VmFnOf(c, 'moveSelectCursor').call(c.rop2.session, delta); },
    // The select box hangs off the LIVE map origin (Map_getShowY @ 0x5d010),
    // not the DP rect: boxY = showY + ((H-74-showY)-contentH)>>1 (@ 0x3c7d4).
    selectShowY() { const v = c.rop2.session.camFx?.view?.showY; return Number.isInteger(v) ? v : 0; },
    selectRetiring() { return c.rop2.session?.selectRetiredThisFrame === true; },
    /** @param {any} row @param {any} occurrenceId @param {any} via */ selectConfirm(row, occurrenceId, via) { rop2VmFnOf(c, 'beginSelectConfirm').call(c.rop2.session, row, occurrenceId, via); },
    /** @param {any} via */ selectBack(via) {
      // MenuFrame back zone: pause the countdown (STimerPause @ 0x3d334) and
      // open the game menu OVER the still-live select.
      c.rop2FoldSelectTimerWall?.(via);
      try { rop2VmFnOf(c, 'setSelectTimerPaused').call(c.rop2.session, true); } catch (/** @type {any} */ error) {
        c.canvas.dataset.rop2HostError = String(error?.message ?? error);
      }
      void c.openRoP2SelectMenuOverSelect?.(-1, { touchOrigin: via?.touch === true });
    },
    // ---- acquisition popup seam ----
    popupState() {
      if (c.rop2.session.wait !== 'popup' || c.rop2.session.popup === null) return null;
      return { ...c.rop2.session.popup };
    },
    popupDismiss() {
      if (typeof c.rop2.session.requestPopupDismiss === 'function') {
        c.rop2.session.requestPopupDismiss(() => true);
      } else {
        rop2VmFnOf(c, 'dismissPopup').call(c.rop2.session);
      }
    },
    mainFrameCount() { return c.rop2.session?.gameFrameCount; },
  };
}

/**
 * Game-over + credits terminal seam.
 * @param {any} c
 * @returns {any}
 */
function createRop2GameoverCreditsSeam(c) {
  return {
    // ---- game-over seam ----
    gameoverId() {
      if (c.rop2.session.wait !== 'gameover' || c.rop2.session.pendingRequest?.type !== 'gameover') return null;
      return c.rop2.session.pendingRequest.id;
    },
    gameoverResolve() { return rop2VmFnOf(c, 'resolveGameOver').call(c.rop2.session); },
    gameoverFlushEndings() {
      // QuikSave(1) state-1 frame-2 = SaveEndSwitch @ 0x414d4: sob + profile
      // JSON + the PATCHED at + ia re-save @ 0x41654 — the adapter's
      // flushCollectionSave runs the whole unit; the profile-only fallback
      // keeps the old behaviour if storage rejects (sweep-gameover-saves
      // F4/DIFF-1). Approved ROP2-B02: report the real write result so the
      // modal shows 콜렉션 저장완료 only after a successful SaveEndSwitch.
      if (c.recoverRop2PendingProfile && !c.recoverRop2PendingProfile()) return false;
      const ok = c.state.session.host.saves.flushCollectionSave();
      if (!ok && c.state.session.host.saves.handlesCollectionFailure !== true) c.persistRoP2Profile?.();
      return ok;
    },
    // GameFrame_drawGameOver runs inside EventMgr_Render, whose head keeps the
    // play clock running (@ 0x3fcd0): each presentation frame folds into
    // _lPlayTime (the VM is not ticked here).
    /** @param {any} ms */ gameoverPlayFrame(ms) { return rop2VmFnOf(c, 'accruePlayTime').call(c.rop2.session, ms); },
    // SP4: gameover dwell owns no TimerPause caller — the chapter runs.
    /** @param {any} ms */ gameoverChapterFrame(ms) { return rop2VmFnOf(c, 'accrueChapterTime').call(c.rop2.session, ms); },
    gameoverStepMainFrame() {
      try {
        return rop2VmFnOf(c, 'stepMainFrame').call(c.rop2.session);
      } catch {
        return undefined;
      }
    },
    get gameFrameCount() { return c.rop2.session?.gameFrameCount | 0; },
    gameoverFrameCount() { return c.rop2.session?.gameFrameCount | 0; },
    // EAFrame_Finalize @ 0x38c98-@ 0x38ca0: MainFrame_Get -> store 0.
    resetMainFrame() { if (c.rop2.session) c.rop2.session.gameFrameCount = 0; },
    // Collection hub backdrop/dn-arrow phase: GameMenu_drawBack @ 0x4801c reads
    // the process MainFrame word — never a per-mount counter.
    collectionMainFrame() { return c.rop2.session?.gameFrameCount | 0; },
    /** @param {any} endingId @param {any} destination */ gameoverFinish(endingId, destination) { void c.applyRop2GameOverLanding?.(endingId, destination); },
    // ---- credits seam ----
    // SP3/SP4: the credits roll owns neither pause — both clocks accrue.
    /** @param {any} ms */ creditsPlayFrame(ms) { return rop2VmFnOf(c, 'accruePlayTime').call(c.rop2.session, ms); },
    /** @param {any} ms */ creditsChapterFrame(ms) { return rop2VmFnOf(c, 'accrueChapterTime').call(c.rop2.session, ms); },
    creditsFinished() {
      // The native free path: the host roll reached its threshold
      // (floor((16L+395)/3) @ 0x3bb44) so the adapter ran the freeStaff half
      // (Text_unloadText(5) + em[0x4b4]=0 @ 0x3b844); release the parked slot-26
      // wait here (resolveCredits = the freeStaff write).
      try {
        rop2VmFnOf(c, 'resolveCredits').call(c.rop2.session);
        c.canvas.dataset.rop2CreditsFinished = '1';
        publishRop2WaitState(c, c.rop2.session.snapshot());
      } catch (/** @type {any} */ error) {
        c.canvas.dataset.rop2CreditsError = String(error?.message ?? error);
      }
    },
  };
}

/**
 * Save-projection seam (live game/run/item/profile records).
 * @param {any} c
 * @returns {any}
 */
function createRop2SavesSeam(c) {
  return {
    // ---- saves seam ----
    saveGameState() { return c.rop2.session.game; },
    saveRunRecord() { return projectRoP2RunRecord(c.rop2.session); },
    saveItemState() {
      const g = c.rop2.session.game;
      // ROP2-B18: the web-only delayed-pickup queue rides the save envelope
      // beside "ia" (no native lane); copy the entries so the adapter's
      // validated snapshot cannot alias live VM mutations.
      const pending = Array.isArray(g.pendingBagPickups)
        ? g.pendingBagPickups.map(/** @param {any} e */ (e) => (e && typeof e === 'object' ? { ...e } : e))
        : [];
      return { itemSlots: g.itemSlots ?? [], collSwitch: g.collSwitch ?? 0, pendingBagPickups: pending };
    },
    // GameData_LoadItemData @ 0x40d64 — NetMenu state 30 entry @ 0x6c988.
    titleLoadItemData() { return c.state.session.host.saves.loadItemRecord(); },
    // MTX_Result_CB @ 0x696f8 result 0 -> NetMenu_buySuc @ 0x6ab28.
    /** @param {any} item */ titlePurchaseItem(item) {
      return purchaseRop2TitleItem(c.rop2.session?.game, c.state.session.host.saves, item, c.patchPolicy);
    },
    saveItemRecord() {
      try {
        return c.state.session.host.saves.saveItemRecord({ policy: c.patchPolicy }) === true;
      } catch {
        return false;
      }
    },
    saveProfileState() { return c.rop2.session.exportProfile(); },
    // Collection-hub Proc S=4 edge (Collection_Proc @ 0x7491c calls
    // GameData_SaveGame @ 0x41750, which tails GameData_SaveItemData
    // @ 0x41a28): the same adapter path the in-game save uses. Never throws:
    // false means not persisted (the hub keeps its pending flag).
    saveRun() {
      try {
        return c.state.session.host.saves.saveRun() === true;
      } catch {
        return false;
      }
    },
    /** @param {any} decoded @param {any} options */ installRunSave(decoded, options) {
      const landing = typeof c.applyRop2RunLanding === 'function'
        ? c.applyRop2RunLanding(decoded, options ?? {})
        : Promise.resolve(undefined);
      c.rop2.runLandingPromise = landing;
      return landing;
    },
  };
}

/**
 * Minigame mount/resolve + route-inspector seam.
 * @param {any} c
 * @returns {any}
 */
function createRop2MinigameRouteSeam(c) {
  return {
    // ---- minigame mount seam (contract.js ctx + resolveMinigame) ----
    /** @param {any} slot */ minigameCreateCtx(slot) { return rop2VmFnOf(c, 'minigameCreateCtx').call(c.rop2.session, slot); },
    /** @param {any} pack */ minigameResolve(pack) { return resolveRop2MinigameSeam(c, pack); },
    /** @param {any} deltaMs @param {any} clock @param {any} opts */ minigameAdvanceClock(deltaMs, clock, opts) {
      c.rop2.session?.setWallClockNow?.(() => readRop2WallMs(c));
      const headAt = c.rop2.session?._frameHeadAt;
      const prePollMs = opts?.prePollMs !== undefined
        ? opts.prePollMs
        : (typeof headAt === 'number' && headAt > 0 ? Math.max(0, Math.floor(readRop2WallMs(c) - headAt)) : 0);
      try {
        rop2VmFnOf(c, 'advanceGameClock').call(c.rop2.session, deltaMs, 1, clock, { ...opts, prePollMs });
      } catch { /* expected: clock not owner-eligible */ } finally {
        c.rop2.session?.setWallClockNow?.(null);
      }
    },
    // ---- route/inspector helpers for the surfaces ----
    sessionWait() { return c.rop2.session.wait; },
    sessionMapId() { return c.rop2.session.mapId; },
  };
}

/**
 * ONE host seam object: every call into the live VM goes through here; a
 * function the refactor has not exposed throws a greppable
 * "rop2 host seam MISSING" error, never a crash.
 * @param {any} c
 * @returns {any}
 */
export function createRop2SessionSeam(c) {
  return {
    ...createRop2TitleSeam(c),
    ...createRop2TitlePhaseSeam(c),
    ...createRop2SelectPopupSeam(c),
    ...createRop2GameoverCreditsSeam(c),
    ...createRop2SavesSeam(c),
    ...createRop2MinigameRouteSeam(c),
    get gameFrameCount() { return c.rop2.session?.gameFrameCount | 0; },
  };
}

/**
 * @param {boolean} on
 * @returns {void}
 */
function applyRop2NetworkCadence(on) {
  setRoP2NetworkCadence(on);
  if (on === true) installRoP2NetFrameRate();
  else installRoP2MenuFrameRate();
}

/**
 * Browser audio element for one adapter voice. Prefer the media port; fall
 * back to the host window's Audio constructor or the process global.
 * @param {any} c
 * @param {string} src
 * @returns {any}
 */
function createRop2AudioPlayer(c, src) {
  try {
    const fromPorts = c.ports?.media?.createElement?.(src);
    if (fromPorts) return fromPorts;
  } catch {
    /* expected: minimal FakeAudio stub lacks DOM element methods */
  }
  const AudioCtor = c.win?.Audio ?? (typeof Audio === 'function' ? Audio : null);
  return typeof AudioCtor === 'function' ? new AudioCtor(src) : null;
}

/**
 * Adapter host-context bag (read lazily so the boot sequence can fill it).
 * @param {any} c
 * @param {any} rop2Session
 * @returns {any}
 */
function createRop2HostContext(c, rop2Session) {
  return {
    ctx: c.renderer.ctx,
    canvas: c.canvas,
    hfPen: c.state.session.hfPen,
    policy: c.patchPolicy,
    publish: /** @param {any} key @param {any} value */ (key, value) => { try { c.canvas.dataset[key] = String(value); } catch { /* expected: detached node */ } },
    mapper: {
      /** @param {any} clientX @param {any} clientY */ toLogical(clientX, clientY) {
        const rect = c.canvas.getBoundingClientRect?.();
        if (!rect || !rect.width || !rect.height) return null;
        const { lcdW, lcdH } = liveRop2Lcd(c.canvas);
        // Correctly-rounded inverse mapping (multiply-first): the old
        // (Δ/width)*240 order floored exact cell-edge taps into the previous
        // cell (see handleRoP2SoftkeyTap).
        return {
          x: Math.floor(((clientX - rect.left) * lcdW) / rect.width),
          y: Math.floor(((clientY - rect.top) * lcdH) / rect.height),
        };
      },
    },
    gameTickMs: 50, // MyTimer @ 0x68b4c: menus/title/overlays run at 20 fps
    gameplayCadence: () => getRoP2FrameSliceMs(),
    frameClock: makeFrameClock({ gameTickMs: 50 }),
    // ONE _cSprMSubTitle frame byte for the title adapter, the host OptMenu
    // overlay and the Collection hub (GameMenu_drawSubMenuTitle @ 0x46e88).
    subTitlePhase: ROP2_SUBTITLE_PHASE,
    now: () => readRop2WallMs(c), // S18-17 wall clock for the 60 s connection deadline
    // S07-01/S18-17: Network_Connect @ 0x6a000 tail-calls MyTimer_setFrameRateNet
    // @ 0x68b58; Network_Close @ 0x693dc tails into MyTimer_setFrameRateMenu
    // @ 0x68b4c. The adapter calls this only on state-2 entry/exit.
    networkCadence: /** @param {any} on */ (on) => applyRop2NetworkCadence(on),
    content: () => c.rop2.content,
    assets: () => c.state.art.hostArt,
    // KeywordDscMenu_loadKeywordImg @ 0x593b8 (GM_LoadImage ic/IMG_CU_%02d):
    // a cached image, or null while it loads (the next frame shows it).
    kwImage: /** @param {any} idx */ (idx) => rop2HubKwImage(c, idx),
    siteBase: siteBaseFromUrl(typeof c.locationHref === 'function'
      ? c.locationHref()
      : (typeof location !== 'undefined' ? location.href : '/')),
    storage: c.ports?.storage ?? undefined,
    createPlayer: /** @param {any} src */ (src) => createRop2AudioPlayer(c, src),
    globalFrame: () => (c.rop2.session?.gameFrameCount ?? 0),
    session: rop2Session,
    inGame: () => c.state.session.gameStarted && rop2InstalledElementOwner(c) !== 'OptMenu',
    elementOwner: () => rop2InstalledElementOwner(c),
    keyLatch: c.state.input.keyLatch,
    onClearTouchPoint: () => rop2TakeTouchPoint(c.state.input.keyLatch),
    onMenuFrameRenderHead: () => {
      if (c.state.session.gameStarted) return;
      if (typeof c.rop2PreGameTouchFrameHead === 'function') c.rop2PreGameTouchFrameHead({ menuHead: true });
    },
  };
}

/**
 * @param {any} c
 * @returns {Promise<any>}
 */
async function buildRop2HostArt(c) {
  const manifest = c.rop2.pack2.manifest;
  const banks = /** @type {any} */ ({});
  /** @param {string} key @param {string} name */
  async function loadHostBank(key, name) {
    const record = manifest.recordByName.get(name);
    if (!record) throw new Error(`rop2 host art: missing manifest record ${name}`);
    const list = [];
    for (const id of record.imageIds ?? []) {
      const image = manifest.imageById.get(id);
      list.push(image ? await c.renderer.loadImage(image.src, image.format) : null);
    }
    banks[key] = list;
    return list;
  }
  await loadHostBank('PRESS', 'i/IMG_PRESS');
  await loadHostBank('GRADE', 'i/IMG_GRADE_12');
  // Boot splash art (GameInfo_Initialize @ 0x38138-0x38160 / EAFrame_Initialize @ 0x38a88).
  await loadHostBank('GRADE00', 'i/IMG_GAME_GRADE_00');
  await loadHostBank('GRADE01', 'i/IMG_GAME_GRADE_01');
  await loadHostBank('LOGO', 'i/IMG_LOGO');
  await loadHostBank('STIMER', 'i/IMG_STIMER');
  await loadHostBank('GUI', 'i/IMG_GUI');
  await loadHostBank('CMENU', 'i/IMG_CMENU');
  await loadHostBank('I', 'i/IMG_I');
  await loadHostBank('GOV', 'i/IMG_GOV');
  // Collection dots/labels share the menu GMEM bank (i/IMG_GMENU); guarded so
  // host art gains no new throw path (Pack 2 fix note).
  if (manifest.recordByName.get(ROP2_MENU_BANKS.gmenu)) {
    await loadHostBank('GMEM', ROP2_MENU_BANKS.gmenu);
  }
  const rawSprites = c.rop2.pack2.sprites?.raw?.sprites ?? [];
  const sprites = /** @type {any} */ ({});
  const spriteImages = /** @type {any} */ ({});
  /** @param {string} key @param {string} definitionName @param {string} containerName @param {number | null} expectedActions */
  async function attachHostSprite(key, definitionName, containerName, expectedActions) {
    const entry = rawSprites.find(/** @param {any} item */ (item) => item.name === definitionName && item.payloadHex);
    if (!entry) throw new Error(`rop2 host art: missing sprite payload ${definitionName}`);
    const rec = parseSpriteRecord(Uint8Array.from(entry.payloadHex.match(/../g) ?? [], (h) => Number.parseInt(h, 16)), entry.name, { policy: c.patchPolicy });
    if (Number.isInteger(expectedActions) && rec.actions.length !== expectedActions) {
      throw new Error(`rop2 host art: ${definitionName} actions ${rec.actions.length} != ${expectedActions}`);
    }
    sprites[key] = rec;
    spriteImages[key] = await loadHostBank(`${key}_CONTAINER`, containerName);
  }
  await attachHostSprite('TITLE', 's/SPR_TITLE', 'i/IMG_TITLE', 4);
  await attachHostSprite('MAIN', 's/SPR_MAIN', 'i/IMG_MAIN', 40);
  await attachHostSprite('M_SUB', 's/SPR_M_SUB', 'i/IMG_M_SUB', 11);
  // NetMenu state 2/24 SPR_CONN (NetMenu_Render @ 0x6c318/@ 0x6bd40).
  // S18-17: SPR_CONN action 0 has 4 cells (SP_getMaxFrame on the 110-byte payload).
  await attachHostSprite('CONN', 's/SPR_CONN', 'i/IMG_CONN', 1);
  await attachHostSprite('GA_OV', 's/SPR_GA_OV', 'i/IMG_GA_OV', null);
  // Collection CharInfo portraits share the menu CH_%02d pairs
  // (s/SPR_CH_%02d + i/IMG_CH_%02d); attached per-pair only when both halves
  // exist, so a missing pair stays an audit miss, never a throw.
  const portraitIds = (c.rop2.content?.chars ?? []).map(/** @param {any} ch */ (ch) => ch?.id).filter(/** @param {any} id */ (id) => Number.isInteger(id));
  for (const charId of portraitIds) {
    const key = `CH_${String(charId).padStart(2, '0')}`;
    const entry = rawSprites.find(/** @param {any} item */ (item) => item.name === `s/SPR_${key}` && item.payloadHex);
    if (!manifest.recordByName.get(`i/IMG_${key}`) || !entry) continue;
    spriteImages[key] = await loadHostBank(key, `i/IMG_${key}`);
    sprites[key] = parseSpriteRecord(Uint8Array.from(entry.payloadHex.match(/../g) ?? [], (h) => Number.parseInt(h, 16)), entry.name, { policy: c.patchPolicy });
  }
  let font = null;
  const glyphsJson = await c.fetchJson('font-glyphs.json').catch(() => null);
  if (glyphsJson && Array.isArray(glyphsJson.koreanBytes) && glyphsJson.koreanBytes.length === 2350 * 22) {
    font = { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page };
  }
  return { banks, sprites, spriteImages, font };
}

/**
 * @param {any} c
 * @returns {Promise<any>}
 */
function ensureRop2HostArt(c) {
  if (c.state.art.hostArt) return Promise.resolve(c.state.art.hostArt);
  if (!c.state.art.hostArtPromise) {
    c.state.art.hostArtPromise = buildRop2HostArt(c)
      .then((art) => { c.state.art.hostArt = art; return art; })
      .catch((error) => { c.state.art.hostArtPromise = null; throw error; });
  }
  return c.state.art.hostArtPromise;
}

/**
 * The loader frame (LoadFrame lw3/lw5) runs GameFrame_ReleaseRes: the
 * abandoned run's EventMgr state dies (initTemp), so a later map load never
 * finds a parked script, pending request or banked op24 latch.
 * @param {any} c
 * @returns {void}
 */
function releaseRop2RunInterpreter(c) {
  c.recoverRop2PendingProfile?.();
  c.rop2.menuLoading = null;
  const s = c.rop2.session;
  try {
    s.endEventToIdle();
    s.pendingRequest = null;
    s.pendingMapId = null;
    s.pendingEventDispatch = null;
    s.op21HandoffFrame = false;
    s.ev45a = 0;
    // S18-R4-05: do NOT clear s.playTimePaused. G+0x38 is a process-lifetime
    // byte preserved across GameFrame_ReleaseRes @ 0x44c70 and LoadGame @ 0x42298.
  } catch { /* expected: a halted VM stays halted; the load reports it */ }
}

/**
 * Install the session bridge (session seam, host context, adapter set, hub)
 * and publish its API on the shared host context `c`.
 * @param {any} c
 * @returns {any}
 */
export function createRop2SessionBridgeHost(c) {
  const rop2Session = createRop2SessionSeam(c);
  const hostCtx = createRop2HostContext(c, rop2Session);
  c.state.session.sessionObj = rop2Session;
  c.state.session.hostCtx = hostCtx;
  c.state.session.host = createRoP2HostAdapters(hostCtx);
  // The collection HUB is a pre-game singleton (start-menu row 3), owned here
  // rather than by the in-game adapter set: it mounts from the title start
  // menu before any run starts and paints over the title canvas.
  c.state.session.collectionHub = createRoP2CollectionHubAdapter(hostCtx);
  const api = {
    rop2HubKwImage: /** @param {any} idx */ (idx) => rop2HubKwImage(c, idx),
    rop2VmFn: /** @param {any} name */ (name) => rop2VmFnOf(c, name),
    rop2InstalledElementOwner: () => rop2InstalledElementOwner(c),
    openRop2CollectionHub: () => openRop2CollectionHub(c),
    buildRop2HostArt: () => buildRop2HostArt(c),
    ensureRop2HostArt: () => ensureRop2HostArt(c),
    rop2PublishWaitState: /** @param {any} snap */ (snap) => publishRop2WaitState(c, snap),
    runDigest: () => buildRop2RunDigest(c),
    sceneMusicByte: /** @param {any} mapId */ (mapId) => sceneMusicByteOf(c, mapId),
    drainRop2Audio: () => drainRop2Audio(c),
    rop2ReleaseRunInterpreter: () => releaseRop2RunInterpreter(c),
  };
  Object.assign(c, api);
  return api;
}

export { publishRop2WaitState };
