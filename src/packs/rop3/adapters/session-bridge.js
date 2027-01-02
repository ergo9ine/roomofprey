// @ts-check
/*
 * Pack-3 (`검은방 3` / Room of Prey 3) host session bridge.
 *
 * Builds the single host-side session seam (`rop3Session`), the adapter
 * host-context bag (`hostCtx`), the adapter set (`rop3Host`) and the run-start
 * driver, then stores them on the shared host context `c` (`c.state.session.*`)
 * and installs `c.requestRoP3QuickSave`. Extracted from
 * `src/packs/rop3/index.js` lines 4068-5230 and 6187; every ARM `@0x...`
 * provenance comment, `ORIGINAL-BUG` note and `canvas.dataset.rop3*` key is
 * preserved verbatim.
 *
 * All mutable state lives in `c.state` (see `./state.js`). Cross-lane host
 * methods are always called dynamically on `c` so the module never aliases a
 * sibling lane in a closure at factory init time.
 */

import { clampTouchToFrame } from '../../../platform/shell/host-shell.js';
import { navigateToPackSelector } from '../../../runtime/shell.js';
import { siteBaseFromUrl } from '../../../resources/assets.js';
import { LOGICAL_WIDTH, LOGICAL_HEIGHT } from '../../../resources/maps.js';
import { ROP3_OPTION_SPEED } from '../presentation/render/option-menu.js';
import { ROP3_MISSION } from '../presentation/render/secondary.js';
import { isMovingPaperMot } from '../presentation/render/menu.js';
import { rop3ItemLeafKey, rop3MenuEntryAllows } from '../presentation/ui/menu.js';
import { applyProfileSave, projectProfileSave } from '../presentation/ui/saves.js';
import { createRoP3HostAdapters, createRoP3RunDriver, wireRoP3CashCursor } from '../presentation/ui/index.js';
import {
  foldPlaytimeForSaveRoP3, incSaveCntRoP3, playtimeAdvanceRoP3, playtimePauseRoP3,
} from '../domain/saves.js';
import { getSwitchKeywordRop3, getSwitchMissionRop3, rop3MiniMapIdxS8 } from '../domain/state.js';
import {
  getCharName, getKeywordSubect, getMissionTitle, getRoP3RoomTitleNative, miniMapFloor,
} from '../domain/data/catalogs.js';
import { rop3TimeToChar } from '../presentation/render/start-confirm.js';
import {
  attachRoP3HostPolicyHelpers, clampRoP3ClockDelta, createRoP3PatchGate,
  recoverGatedItemPause, resetRop3PlayClockPause, rop3SeedNetSurveyAnswers,
  shouldSkipRop3CleanupFrame,
  ROP3_NB_NATIVE_KEY, ROP3_OPT_NATIVE_KEY, ROP3_QM_NATIVE_KEY,
} from './state.js';

/* pressUDLRKey delta over the keyword list (keyUpDownRowNoLoop @0x777fc, 7 columns). */
const ROP3_KEYWORD_DELTA = Object.freeze({ left: -1, right: 1, up: -7, down: 7 });
/** Mission menu row delta (five rows per page). */
const ROP3_MISSION_DELTA = Object.freeze({ left: -1, right: 1, up: -5, down: 5 });

/**
 * QuitMenu_KeyPressed 0x71488: an OK answer other than 아니오 leaves the app
 * (MC_knlExit(0x1b)). The session bridge is the only caller, so the exit seam
 * lives here instead of in the shared state module.
 * @param {{ canvas: any, rop3Host?: any, stopPump?: (() => void) | null }} args
 * @returns {void}
 */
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

/* ================================ title seam ================================ */

/**
 * Start-menu action dispatcher (`StartMenu_select` / `RestartQ_KeyPressed` /
 * `GameInit_KeyPressed` / `QuitMenu_KeyPressed` arms).
 * @param {any} c
 * @param {any} target
 * @returns {void}
 */
function rop3TitleActivate(c, target) {
  // Start-menu row 0 has no save -> StartMenu_select's direct path
  // (GameData_loadDataType + LoadFrame_setLoadWhat(3)) calls straight in;
  // with a save the same row confirms, then answers 'yes'.
  if (target === 'new-game' || target === 'confirm:newGame:yes') { void c.startRoP3Run('new'); return; }
  if (target === 'confirm:continue:yes') { void c.startRoP3Run('continue'); return; }
  // [P3-C26] RestartQ_KeyPressed 예 @0x8f2dc/@0x8f2e0 and GameInit_KeyPressed 예 @0x8f1d8/@0x8f1dc run
  // GameData_loadDataType(2|3) — the reset and every write — BEFORE RestartSaved_OnMsgOpen @0x8f2e8 /
  // InitComp_OnMsgOpen @0x8f1e4 open the result card; the card key (@0x8e380/@0x8e348) is lw3 only.
  if (target === 'confirm:restart:save' || target === 'confirm:gameinit:save') {
    if (c.state.session.gameStarted || c.state.session.startInFlight) throw new Error('rop3 title: a run is already starting');
    c.state.session.runDriver.prepare(target === 'confirm:restart:save' ? 'restart' : 'gameinit');
    return;
  }
  if (target === 'confirm:restart:yes') { void c.startRoP3Run('restart'); return; }
  // InitComp key -> LoadFrame lw3 (loadDataType(3) already ran at the 예 answer)
  if (target === 'confirm:gameinit:yes') { void c.startRoP3Run('gameinit'); return; }
  if (String(target).startsWith('confirm:')) return; // ':no' answers stay on the start menu
  if (target === 'collection') { c.rop3OpenCollection(); return; } // CollMain_OnMsgOpen (T_D_MM page 9)
  // [P3-C27] MainMenu_selMain row 1 @0x70f90 (HelpMenu_OnMsgOpen(1)) / row 2 @0x70f98 (OptMainMenu_OnMsgOpen(1)).
  if (target === 'help' || target === 'optmain') { c.rop3OpenTitleLeaf(target === 'help' ? 'help' : 'opt'); return; }
  // [SB-19] MainMenu rows 3/4, StartMenu row 3 and the 0x23 survey key open the front surfaces.
  if (target === 'inquiry' || target === 'comm' || target === 'surveymain' || target === 'cash') { c.rop3OpenFront(target); return; }
  if (target === 'exit') {
    // QuitMenu_KeyPressed @0x71488: 아니오 이외의 OK -> MC_knlExit(0x1b).
    rop3ExitSession({
      canvas: c.canvas,
      rop3Host: c.state.session.host,
      stopPump: () => {
        if (c.state.frame.pumpRaf) {
          if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(c.state.frame.pumpRaf);
          c.state.frame.pumpRaf = 0;
        }
      },
    });
    return;
  }
  throw new Error(`rop3 host seam MISSING: title action "${String(target)}" has no wired surface`);
}

/**
 * [rop3-parity-lifecycle] StartMenu_initVal 0x8eed8: with dg_u stored,
 * loadDGameData(0) + loadKGameData into RAM (the collection reads the saved
 * progress), _iMnMapFloor = MiniMap_getCurFloor(_iMiniMapIdx) and
 * _chTime = StartMenu_TimeToChar(_lPlayTime / 1000).
 * @param {any} c
 * @returns {void}
 */
function rop3TitleStartMenuInit(c) {
  const peek = c.state.session.host.saves.peekStoredRun();
  c.state.session.titleRead.hasKg = peek.hasKg;
  const g = c.rop3.session.game;
  try {
    if (peek.profile) applyProfileSave(g, c.rop3.session.profile, peek.profile, { full: true });
    if (!peek.hasDg) return; // Gallery-only saves never create a Continue checkpoint.
    c.importRoP3RunRecord({ run: peek.run }, { full: true, mode0: true });
    if (Number.isInteger(peek.run?.miniMapIdx)) g.miniMapIdx = peek.run.miniMapIdx & 0xff; // [P3-C31] StartMenu_initVal @0x8ef58 loadDGameData(0) -> @0x4dfac
    if (Number.isInteger(peek.run?.heroChar)) g.heroChar = peek.run.heroChar;
  } catch (error) { /* expected: an unreadable stored run keeps the fresh title bank */ c.canvas.dataset.rop3SaveError = String(/** @type {any} */ (error)?.message ?? error); }
  c.state.session.titleRead.floor = miniMapFloor(rop3MiniMapIdxS8(g)); // StartMenu_initVal @0x8ef68 ldrsb -> MiniMap_getCurFloor @0x8ef6c -> _iMnMapFloor @0x8ef80 (255 -> -1 -> floor 0)
  c.state.session.titleRead.timeText = rop3TimeToChar(g.playTimeMs);
}

/**
 * @param {any} c
 * @returns {any}
 */
function rop3TitleReadData(c) {
  const g = c.rop3.session.game;
  return {
    hasKg: c.state.session.titleRead.hasKg,
    floor: c.state.session.titleRead.floor,
    roomTitle: c.rop3ShellCatalog(getRoP3RoomTitleNative, rop3MiniMapIdxS8(g)), // RestartMenu_drawReadData @0x8e78c ldrsb -> ItemData_getRoomTitle @0x8e798
    charName: c.rop3ShellCatalog(getCharName, g.heroChar),
    timeText: c.state.session.titleRead.timeText,
  };
}

/**
 * @param {any} c
 * @param {any} phase
 * @param {any} [opts]
 * @returns {void}
 */
function rop3TitleOnPhase(c, phase, opts) {
  const prev = c.state.session.titleObserved;
  c.state.session.titleObserved = String(phase);
  c.canvas.dataset.rop3TitlePhase = String(phase);
  if (phase === 'title') { c.canvas.dataset.rop3State = 'title'; c.canvas.dataset.rop3VmState = 'title'; }
  if (opts?.deferAudio === true) {
    c.state.session.pendingMainMenuAudio = true;
    return;
  }
  try {
    // Native Title_Render @0x3ff94 latches BGM play on the first non-splash title frame, not at mount.
    // rop3Host.audio title enter is fired when boot.paintTitle draws its first non-splash frame.
    // [P3-C49] MainMenu_OnMsgOpen(0) after a StartMenu cancel plays nothing (@0x71308): the
    // restore below already ran; every other menu entry is the nf3 load + SM_PlayBg arm.
    if (phase === 'menu' && prev !== 'start-cancel' && opts?.silent !== true) {
      c.state.session.pendingMainMenuAudio = false;
      c.state.session.host.audio.handle({ type: 'menu', menu: 'main', phase: 'open' });
    }
    // [P3-C49] StartMenu_OnMsgOpen @0x8efd4: SM_ReleaseBgSnd on both arms (@0x8efec / @0x8f054).
    else if (phase === 'start') c.state.session.host.audio.handle({ type: 'menu', menu: 'start', phase: 'open' });
    // [P3-C49] StartMenu_KeyPressed -16: the loaded latch from the top (@0x8ee9c-@0x8eeb0).
    else if (phase === 'start-cancel') c.state.session.host.audio.handle({ type: 'menu', menu: 'start', phase: 'cancel' });
  } catch (error) {
    /* expected: audio reducer rejects a title-phase entry in minimal harnesses */
    c.canvas.dataset.rop3AudioDrainError = String(/** @type {any} */ (error)?.message ?? error);
  }
}

/**
 * [SB-12 hand-off] MainMenu_checkTouchPoint 0x70b70-0x70b78 / StartMenu_checkTouchPoint 0x8eb74-0x8eb7c:
 * a row MOVE by touch is SM_PlayEff(0, 0) (0x8a4b8 -> PlayEffSound 0x8a4a0, no gate) — the reducer's
 * op-92 arm is that call (audio.js stays untouched: PB-A owns it).
 * @param {any} c
 * @param {number} id
 * @returns {void}
 */
function rop3TitleTouchSfx(c, id) {
  try { c.state.session.host.audio.handle({ type: 'opcode', opcode: 92, operand: id & 0xff }); } catch (error) {
    /* expected: audio reducer rejects the op-92 cue in minimal harnesses */
    c.canvas.dataset.rop3AudioDrainError = String(/** @type {any} */ (error)?.message ?? error);
  }
}

/**
 * @param {any} c
 * @returns {any}
 */
function rop3FrontPaper(c) {
  return c.rop3.frontPaper({ skipAnim: () => c.rop3OptionCells()[8] === 1 });
}

/**
 * @param {any} c
 * @param {any} kind
 * @returns {void}
 */
function rop3FrontAudio(c, kind) {
  try { c.state.session.host.audio.handle({ type: 'menu', menu: 'front', phase: kind }); } catch (error) { /* expected: front audio cue is best-effort */ c.canvas.dataset.rop3AudioDrainError = String(/** @type {any} */ (error)?.message ?? error); }
}

/**
 * CashMain_OnMsgOpen 0x6fbf4/0x6fbf8: GameData_loadItemData + loadCashData (both arms).
 * @param {any} c
 * @returns {any}
 */
function rop3FrontCashBank(c) {
  /** @type {any} */
  let cash = { cash: [0, 0, 0, 0, 0], collItem: [0, 0, 0, 0] };
  try { cash = c.state.session.host.saves.loadCashData(); } catch { cash.readFailed = true; }
  if (c.state.session.host?.net?.globals && Array.isArray(cash.svAnswers)) {
    c.state.session.host.net.globals.svAnswers = [...cash.svAnswers];
  }
  /** @type {any[]} */
  let itemSlots = [];
  try {
    const saved = c.state.session.host.saves.peekStoredRun();
    if (saved?.readFailed) cash.readFailed = true;
    itemSlots = [...(saved?.item?.itemSlots ?? [])];
  } catch { cash.readFailed = true; }
  if (!cash.readFailed && c.rop3.session?.game) c.rop3.session.game.itemSlots = [...itemSlots];
  // An empty bag is a valid purchase target. A failed read must block the grant.
  return { ...cash, itemSlots: cash.readFailed ? null : itemSlots };
}

/**
 * RankMain_OnMsgOpen(1) 0x6ffac: GameData_loadKGameData into RAM
 * (the titleStartMenuInit pattern).
 * @param {any} c
 * @returns {void}
 */
function rop3FrontRankLoad(c) {
  const peek = c.state.session.host.saves.peekStoredRun();
  if (peek.profile) {
    try { applyProfileSave(c.rop3.session.game, c.rop3.session.profile, peek.profile, { full: true }); } catch (error) { /* expected: unreadable stored profile keeps the live rank bank */ c.canvas.dataset.rop3SaveError = String(/** @type {any} */ (error)?.message ?? error); }
  }
}

/**
 * Network_setMyData inputs (RAM after loadKGameData).
 * @param {any} c
 * @returns {any}
 */
function rop3FrontRankLive(c) {
  const p = projectProfileSave(c.rop3.session.game, c.rop3.session.profile); // compPercent recomputed = CollMain_checkCompPercent
  // GameFrame_getRankTimerLimit @0x4ffec: ldrb +0x4a == 0 -> 0x258; else SIGNED (0x927c0 - i64 +0x50) / 1000
  // (__aeabi_ldivmod 0x9ccc8 @0x50028, trunc toward zero), low word stored @0x7fbcc [R#16]
  const rank = p.rankFlag !== 0 ? (Math.trunc((600000 - p.rankFrameTimeMs) / 1000) | 0) : 600;
  return { playTimeMs: p.playTimeMs, clearCnt: p.clearCnt, percent: p.compPercent, rankTimer: rank, rankFlag: p.rankFlag, phone: '' };
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function rop3FrontKgExists(c) {
  try { return c.state.session.host.saves.peekStoredRun().hasKg === true; } catch { /* expected: unreadable saves report no collection */ return false; }
}

/**
 * @param {any} c
 * @returns {number}
 */
function rop3FrontMainSel(c) {
  try { return c.state.session.host.title.status()?.menuSel ?? 0; } catch { /* expected: title not mounted */ return 0; }
}

/* ================================ saves seam ================================ */

/**
 * @param {any} c
 * @returns {any}
 */
function rop3SaveGameState(c) {
  return {
    game: c.projectRoP3RunRecord(), // codec-shaped dg_u projection
    // Codec-shaped kg_h projection with LIVE bank values (never the
    // {version,endings,options} profile object: it shares no codec key
    // and encoded as 202 zero bytes — see projectProfileSave and
    // .analysis/packs23/rop3-save-fix.md). Fresh object per call, so the
    // adapter's applyLoad mutates a copy, never live state.
    profile: projectProfileSave(c.rop3.session.game, c.rop3.session.profile),
    item: { itemSlots: c.rop3.session.game.itemSlots },
  };
}

/**
 * @param {any} c
 * @param {any} decoded
 * @param {any} options
 * @returns {any}
 */
function rop3InstallRunSave(c, decoded, options) {
  // [rop3-parity-lifecycle] mode 2 (@0x4e950) never lands on the saved
  // map: kg_h + the filtered bag install here, the run driver then runs
  // the map-0 opening (lw3 after initDGameData).
  if (options?.full === false) { c.importRoP3RunRecord(decoded, { full: false }); return; }
  // [P3-S21-10] GameData_loadDataType(1) @0x4e96c restores the records in
  // the key callback; the lw3 map load/PlaytimeStart/Render belongs to
  // the next timer frame (LoadFrame_setLoadWhat @0x6d750 installs only).
  c.importRoP3RunRecord(decoded, { full: true });
  return c.stageRoP3Opening({ decoded, options: options ?? {} });
}

/**
 * @param {any} c
 * @returns {void}
 */
function rop3GameoverFlushEndings(c) {
  try { c.state.session.host.saves.saveProfile(c.rop3.session.exportProfile()); } catch (error) {
    /* expected: profile write is best-effort on collection flush */
    c.canvas.dataset.rop3SaveError = String(/** @type {any} */ (error)?.message ?? error);
  }
}

/**
 * [rop3-host-r4] Gameover collection save (native QuickSave_OnMsgOpen(1) ->
 * SysMenu_ProcessSave step 2 -> GameData_saveType(3) 0x4f170): the kg_h-only
 * write with compPercent recomputed (saves.flushCollectionSave preserves the
 * live dg_u/it_e halves). D1 host feed line.
 * @param {any} c
 * @returns {boolean}
 */
function rop3GameoverCollectionSave(c) {
  try { return c.state.session.host.saves.flushCollectionSave() === true; } catch (error) {
    /* expected: a failed collection write reports through the dataset */
    c.canvas.dataset.rop3SaveError = String(/** @type {any} */ (error)?.message ?? error);
    return false;
  }
}

/**
 * @param {any} c
 * @returns {number | null}
 */
function rop3GameoverId(c) {
  if (c.rop3.session.wait !== 'gameover' || c.rop3.session.pendingRequest?.type !== 'gameover') return null;
  return c.rop3.session.pendingRequest.id;
}

/**
 * ORIGINAL-BUG P3-S17-R2-03: QuickSave_KeyPressed 0x530a8 unconditionally
 * writes 4 to em+0x503 on step 1 dismissal, drawing one black gameover
 * cleanup frame even for non-death saves.
 * @param {any} c
 * @param {number} type
 * @returns {void}
 */
function rop3OnMsgEvent(c, type) {
  if (shouldSkipRop3CleanupFrame(type, c.rop3.session?.wait ?? null, c.patchPolicy ?? null)) return;
  if (typeof c.rop3?.session?.onMsgEvent === 'function') c.rop3.session.onMsgEvent(type);
}

/* =============================== select seam ================================ */

/**
 * The live select struct (op 87..90) for the adapter's row/cursor/back-zone
 * walk — the same fields the native row loop reads (EventMgr_checkTouchSelect
 * 0x41dc4 walks rows, compares the cursor halfword 0x41f08, injects -5 on
 * the cursor row 0x41f20).
 * @param {any} c
 * @returns {any}
 */
function rop3SelectState(c) {
  const s = c.rop3.session;
  if (s.wait !== 'select' || s.select === null) return null;
  const sel = s.select;
  return {
    options: sel.options.map((/** @param {any} o */ (o) => ({ labelText: o.labelText }))),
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
    timerLoaded: sel.timerShow === 1 && c.rop3StimerImage() !== null,
  };
}

/**
 * @param {any} c
 * @param {number} delta
 * @returns {any}
 */
function rop3SelectShift(c, delta) {
  try { return c.rop3.session.moveSelectCursor(delta); } catch (error) {
    /* expected: a halted select rejects cursor motion */
    c.canvas.dataset.rop3SelectError = String(/** @type {any} */ (error)?.message ?? error);
    return null;
  }
}

/**
 * [S14-04] EventMgr_KeyPressed 0x49850-0x49860: first UP/DOWN unpauses
 * choice timer at key event via EventMgr_STimerPause(0) 0x4288c.
 * @param {any} c
 * @param {number} nowMs
 * @returns {any}
 */
function rop3SelectTimerStart(c, nowMs) {
  try { return c.rop3.session.startSelectTimerAt(nowMs); } catch (error) {
    /* expected: a select without an armed STimer rejects the start sample */
    c.canvas.dataset.rop3SelectError = String(/** @type {any} */ (error)?.message ?? error);
    return null;
  }
}

/**
 * @param {any} c
 * @param {number} row
 * @param {any} occurrenceId
 * @param {any} via
 * @returns {any}
 */
function rop3SelectConfirm(c, row, occurrenceId, via) {
  try { return c.rop3.session.beginSelectConfirm(row, occurrenceId, via); } catch (error) {
    /* expected: a retired select rejects the confirm */
    c.canvas.dataset.rop3SelectError = String(/** @type {any} */ (error)?.message ?? error);
    return null;
  }
}

/**
 * selectShift/selectConfirm ride the VM's OWN verbs (moveSelectCursor
 * / beginSelectConfirm); selectBack is the -16 arm of
 * EventMgr_KeyPressed 0x49804: TimerPause/RTimerPause/STimerPause +
 * GameMenu_OnMsgOpen(0,1) 0x59108 with the select LEFT PARKED (the
 * pump's shell-hold arms reproduce the pause; unpausing is the menu's
 * own close tail 0x5674c family).
 * @param {any} c
 * @returns {string}
 */
function rop3SelectBack(c) {
  // EventMgr_KeyPressed @0x49804-@0x49814: -16 returns while the
  // answered close phase word (+0x1c) is nonzero.
  if (c.state.shell.shell.menu !== null || c.state.shell.shell.leaf !== null) return 'menu-open';
  const closePhase = c.rop3.session.select?.closePhase;
  if (Number.isInteger(closePhase) && closePhase !== 0) {
    c.canvas.dataset.rop3MenuKey = 'select:-16:answered';
    return 'answered';
  }
  const out = c.rop3OpenGameMenu();
  c.canvas.dataset.rop3MenuKey = `select:-16:${out}`;
  return out;
}

/* ============================ run-state seam ================================ */

/**
 * [P3-C33] QuickSave_getNoSave 0x52368 twin: the _isNoSave byte 0xbcc1c
 * that op25 raises (0x4b1b8) and the manual save (SysMenu_select row 1
 * 0x5677c) reads.
 * @param {any} c
 * @returns {boolean}
 */
function rop3IsNoSave(c) { return c.rop3.session.game?.noSave === true; }

/**
 * [P3-C38] the frames on which no manual save can exist (quicksave3's belt
 * asks this before a mode-0 open).
 * @param {any} c
 * @returns {string | null}
 */
function rop3ManualSaveBlockedBy(c) {
  if (c.state.mini.active) return 'minigame';
  const w = c.rop3.session?.wait ?? null;
  return w === 'minigame' || w === 'gameover' || w === 'credits' ? w : null;
}

/**
 * [rop3-parity-lifecycle] every save opens QuickSave_OnMsgOpen first
 * (0x53138 PlaytimePause(1): the live run folds into _lPlayTime), then
 * saveKGameData clamps it back into RAM (0x4e874/0x4e8d8).
 * @param {any} c
 * @param {any} [opts]
 * @returns {void}
 */
function rop3FoldPlaytimeForSave(c, opts = true) {
  if (opts !== false && opts?.pause !== false) {
    try { playtimePauseRoP3(c.state.frame.playClock, c.rop3.session.game, 1); } catch (error) {
      /* expected: playtime pause requires a live game bank */
      c.canvas.dataset.rop3SaveError = String(/** @type {any} */ (error)?.message ?? error);
    }
  }
  foldPlaytimeForSaveRoP3(c.rop3.session.game);
}

/* ============================== minigame seam =============================== */

/**
 * MiniGame_TimerSet/Pause 0x7919c/0x79134/0x79138 each sample
 * MC_knlCurrentTime: the clock translates the wall interval since the mount
 * into the minigame's ctx clock domain.
 * @param {any} c
 * @param {number} slot
 * @param {number} miniNow
 * @param {number | null} mountWall
 * @returns {(() => number) | undefined}
 */
function rop3MinigameMountClock(c, slot, miniNow, mountWall) {
  if (mountWall === null) return undefined;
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
  return () => {
    const mini = c.state.mini.active;
    if (mini && mini.slot === slot) {
      let now = mini.clockMs + Math.floor(mini.wallPendingMs || 0);
      const pumpWall = c.state.frame.pumpWallLastMs;
      if (typeof pumpWall === 'number' && pumpWall) {
        now += c.rop3WallNow() - pumpWall;
      }
      return now;
    }
    return miniNow + (c.rop3WallNow() - mountWall);
  };
}

/**
 * MiniGame_Initialize 0x7e0e8 runs on the SAME global UM_Random state as
 * every script opcode: Light draws UM_Rand(0,1) for slot 2 (0x7e52c) /
 * UM_Rand(2,3) for slot 3 (0x7e320), Digi draws its commands and Puzzle its
 * row. Supply the VM's stream (UM_Rand 0x8f698) so the host launch consumes
 * the native draws in order. create() validates the range (fail closed).
 * @param {any} c
 * @param {number} lo
 * @param {number} hi
 * @returns {number}
 */
function rop3MinigameRng(c, lo, hi) {
  const loN = Math.ceil(lo);
  const hiN = Math.floor(hi);
  if (!Number.isInteger(loN) || !Number.isInteger(hiN) || hiN < loN) {
    throw new RangeError(`rop3 minigame rng: bad range [${String(lo)},${String(hi)}]`);
  }
  return c.rop3.session.rng(loN, hiN);
}

/**
 * The VM parks with wait='minigame' and pendingRequest {slot,backImgIdx}
 * (op23 two-stage request); the host builds the launch ctx the committed
 * contract demands and resolves through the VM's own resolveMinigame
 * (MiniGame_ExitMiniGame: the slot's OWN SUC/FAIL bit + origin re-entry).
 * @param {any} c
 * @param {number} slot
 * @returns {any}
 */
function rop3MinigameCreateCtx(c, slot) {
  const g = c.rop3.session.game;
  const miniNow = Number.isFinite(c.rop3.session.gameTimeMs) ? c.rop3.session.gameTimeMs : 0;
  // MiniGame_TimerSet/Pause @0x7919c/@0x79134/@0x79138 each sample
  // MC_knlCurrentTime: translate the wall interval since the mount into
  // the minigame's ctx clock domain.
  const mountWall = typeof c.rop3WallNow === 'function' ? c.rop3WallNow() : null;
  const ctx = {
    slot,
    nowMs: miniNow,
    clock: rop3MinigameMountClock(c, slot, miniNow, mountWall),
    /** @param {any} lo @param {any} hi */
    rng: (lo, hi) => rop3MinigameRng(c, lo, hi),
  };
  if (slot === 0 || slot === 1) {
    // Persisted _iAnalogKey @0xa8134 (dg_u analogKey0): the dial answer
    // is store data, never fabricated — when the live run carries no
    // 4-byte key the contract throws BY DESIGN (mount fails closed).
    if (Array.isArray(g.analogKey0) && g.analogKey0.length === 4) /** @type {any} */ (ctx).answer = [...g.analogKey0];
  }
  return ctx;
}

/**
 * @param {any} c
 * @param {number} deltaMs
 * @returns {void}
 */
function rop3MinigameAdvanceClock(c, deltaMs) {
  try { c.rop3.session.advanceGameClock(deltaMs); } catch { /* expected: clock not owner-eligible */ }
}

/**
 * [SB-03/P3-C04] MiniGame_SetPop 0x7b2a4/0x7b2ac and ExitMiniGame
 * 0x7d578/0x7d580 bank through TimerPause(1): accrue the transition
 * interval onto clocks actually RUNNING (a load-paused clock banks zero),
 * never resume, never poll.
 * @param {any} c
 * @param {number} deltaMs
 * @returns {void}
 */
function rop3MinigameBankClock(c, deltaMs) {
  try { c.rop3.session.bankRoP3Timers(deltaMs); } catch { /* expected: clock not owner-eligible */ }
}

/**
 * Sample the wall clock at the pause boundary and stamp the pump anchors;
 * the interval since the last rAF slice belongs to the clocks, not to the
 * frame that never ran (S18-06).
 * @param {any} c
 * @param {boolean} pause
 * @returns {number}
 */
function rop3SamplePauseBoundary(c, pause) {
  if (!pause) return 0;
  const frame = c.state.frame;
  // `typeof` guards keep this seam usable by the committed host harness,
  // which executes this method with only the original bindings: no wall/perf
  // sample there means no extra boundary.
  const wallNow = typeof c.rop3WallNow === 'function' ? c.rop3WallNow() : Date.now();
  const wallLast = typeof frame.pumpWallLastMs === 'number' ? frame.pumpWallLastMs : 0;
  const boundaryMs = wallLast ? wallNow - wallLast : 0;
  if (typeof frame.pumpPerfLastMs === 'number') {
    frame.pumpPerfLastMs = typeof c.rop3MonotonicNow === 'function' ? c.rop3MonotonicNow() : wallNow;
  }
  if (typeof frame.pumpWallLastMs === 'number') frame.pumpWallLastMs = wallNow;
  return boundaryMs;
}

/**
 * Clocks that are RUNNING bank through the boundary (0x5011c-0x50138);
 * a paused clock banks nothing (0x500fc beq 0x50100).
 * MiniGame_SetElementFunc 0x7d3a8 installs GameFrame_HideNotify
 * (GOT +0x768 0x50180): hide banks room and playtime clocks through
 * the hide boundary for minigame owners too (S18-01).
 * SetPop / Exit freeze call does not bank again or pause playtime.
 * @param {any} c
 * @param {boolean} flag
 * @param {any} options
 * @returns {boolean}
 */
function rop3PauseBanksEligible(c, flag, options) {
  if (flag !== true) return false;
  if (c.state.session.gameStarted === false) return false;
  let wait = null;
  try { wait = c.rop3?.session?.wait ?? null; } catch { /* expected: non-session harness */ }
  return options?.lifecycle === true || wait !== 'minigame';
}

/**
 * @param {any} c
 * @param {number} boundaryMs
 * @returns {void}
 */
function rop3BankRoomTimers(c, boundaryMs) {
  const frame = c.state.frame;
  // The pump lane owns the unconsumed slice window; `roomWallFracMs` carries
  // the sub-ms remainder across the pause boundary.
  const pendBase = typeof frame.roomWallPendingMs === 'number' && Number.isFinite(frame.roomWallPendingMs)
    ? frame.roomWallPendingMs : null;
  const clamped = clampRoP3ClockDelta(boundaryMs, null);
  if (pendBase === null && clamped === 0) return;
  const pendMs = (pendBase ?? 0) + clamped;
  const wholeMs = Math.floor(pendMs);
  frame.roomWallFracMs = pendMs - wholeMs; // sub-ms remainder carries
  frame.roomWallPendingMs = undefined;
  if (wholeMs !== 0) c.rop3.session.bankRoP3Timers(wholeMs);
}

/**
 * QuickSave_OnMsgOpen also banks PlaytimePause(1) 0x53138.
 * GameFrame_HideNotify banks PlaytimePause(1) 0x5018c.
 * @param {any} c
 * @param {number} boundaryMs
 * @returns {void}
 */
function rop3BankPlayTimers(c, boundaryMs) {
  const frame = c.state.frame;
  const playPend = (Number.isFinite(frame.playWallPendingMs) ? frame.playWallPendingMs : 0) + boundaryMs;
  const playMs = Math.floor(playPend);
  frame.playWallPendingMs = playPend - playMs;
  playtimeAdvanceRoP3(frame.playClock, playMs, c.patchPolicy ?? null);
  playtimePauseRoP3(frame.playClock, c.rop3.session.game, 1);
}

/**
 * [SB-03/P3-C04] QuickSave_OnMsgOpen 0x53128/0x53130 (TimerPause(1) /
 * RTimerPause(1), bank + freeze) and MiniGame_SetPop 0x7b2a4/0x7b2ac:
 * the quicksave machine (saves.js ctx.session) pauses through this seam; the
 * flag must reach the VM verbatim (`flag === true` pauses, anything else
 * resumes — a flagless call would resume).
 * @param {any} c
 * @param {any} flag
 * @param {any} [options]
 * @returns {any}
 */
function rop3PauseTimers(c, flag, options) {
  try {
    // TimerPause(1)/RTimerPause(1)/PlaytimePause(1) read
    // MC_knlCurrentTime INSIDE the pause call (@0x5011c-@0x50138,
    // @0x4fe24-@0x4fe40, @0x4fcc4-@0x4fcec): the interval since the
    // last rAF slice belongs to the clock, not to the frame that never
    // ran. Sample the wall clock at this boundary and bank through it;
    // the next pump starts from the same instant, so nothing is
    // charged twice (S18-06).
    const boundaryMs = rop3SamplePauseBoundary(c, flag === true);
    const bankEligible = rop3PauseBanksEligible(c, flag, options);
    if (bankEligible) {
      rop3BankRoomTimers(c, boundaryMs);
      rop3BankPlayTimers(c, boundaryMs);
    }
    return c.rop3.session.pauseRoP3Timers(flag === true);
  } catch { /* expected: the VM pause seam may reject in minimal harnesses */ return null; }
}

/* ================================ HUD seam ================================= */

/**
 * GameFrame_checkTouchPoint 0x4f870-0x4f8b8 sends HUD acts through
 * MainFrame_KeyPressed: while the GameFrame element is idle the key joins the
 * SAME first-key latch (0x50574-0x50590) and only the frame's KeyProc
 * executes the arm.
 * @param {any} c
 * @returns {boolean}
 */
function rop3HudEventActive(c) {
  const s = c.rop3.session;
  return s?._popupRetirePending === true
    || s?.popupAckedThisFrame?.() === true
    || (s?.funcQueue?.length ?? 0) > 0;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function rop3HudRoomOwnsFrame(c) {
  const shell = c.state.shell.shell;
  return !shell.menu && !shell.leaf && c.rop3.session.wait === null;
}

/**
 * @param {any} c
 * @param {number} key
 * @param {any} point
 * @returns {any}
 */
function rop3HudKey(c, key, point) {
  if (!c.state.session.gameStarted) return;
  const k = Number(key);
  if (rop3HudEventActive(c)) {
    c.canvas.dataset.rop3MenuKey = `hud:0x${(k >>> 0).toString(16)}:event-blocked`;
    return 'event-blocked';
  }
  const shell = c.state.shell.shell;
  if (!shell.menu && !shell.leaf && c.rop3.session.wait === null
    && (c.rop3.session.funcQueue?.length ?? 0) === 0 && k !== -5 && k !== 0x35) {
    if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
      return rop3HudPointKey(c, k, point);
    }
    // GameFrame_KeyPressed @0x50554 stores the first key and returns;
    // the arm runs ONLY in the scheduled GameFrame_Process KeyProc pass
    // (@0x51eac / @0x51ed4). Running `_world3KeyProc` here executed the
    // arm on the input event, before the frame (a quick down/up would
    // open a menu the APK never opens).
    const accepted = c.rop3.session.world3KeyDown(k, performance.now());
    c.canvas.dataset.rop3HudVmKey = String(key);
    c.canvas.dataset.rop3MenuKey = accepted === false
      ? `hud:0x${(k >>> 0).toString(16)}:latched`
      : `hud:pending:0x${k.toString(16)}`;
    return;
  }
  return c.state.session.sessionObj.hudKeyArm(k);
}

/**
 * HUD band tap: MainFrame_PointPress 0x6e464 calls stuOnEvent
 * 0x6e498 (overwrites stu act code at [stu+0x10] on every press)
 * and MainFrame_setTouchPoint 0x6e0f4 (refuses coordinate when
 * pending X > 0). GameFrame_checkTouchPoint 0x4f808 consumes both
 * latches at Process time (0x51e94). rop3HudVmKey is published
 * when the frame latches the classified key.
 * @param {any} c
 * @param {number} k
 * @param {{ x: number, y: number }} point
 * @returns {void}
 */
function rop3HudPointKey(c, k, point) {
  if (!c.state.world.nav || c.state.world.nav.mapId !== c.rop3.session.mapId) c.rop3ResetWorldNav();
  const res = c.rop3.session.world3Touch(point.x, point.y);
  if (c.state.world.nav) c.rop3PublishIdleNav(c.state.world.nav);
  c.canvas.dataset.rop3MenuKey = res?.queued === false
    ? `hud:0x${k.toString(16)}:pending-touch`
    : `hud:0x${k.toString(16)}:queued`;
}

/**
 * The KeyProc arms themselves (run from the frame processor).
 * @param {any} c
 * @param {any} key
 * @returns {any}
 */
function rop3HudKeyArm(c, key) {
  const k = Number(key);
  const d = c.canvas.dataset;
  if (rop3HudEventActive(c)) {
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
  if (rop3HudRoomOwnsFrame(c)) {
    const held = rop3HudHeldKey(c, k, d);
    if (held !== undefined) return held;
  }
  d.rop3HudVmKey = String(k);
  // A HUD notebook leaf (MissionMenu / MiniMap) owns the element: its
  // KeyPressed answers the digit keys (0x37 / 0x39 close once the
  // paper settles, 0x33 is no key of theirs).
  const notebook = rop3HudNotebookKey(c, k);
  if (notebook) return undefined;
  switch (k) {
    case 0x37: return rop3HudMissionKey(c, d); // '7' MissionMenu_OnMsgOpen(1) @0x510f4
    case 0x39: return rop3HudMinimapKey(c, d); // '9' MiniMap_OnMsgOpen(1) @0x51148
    case 0x31: return rop3HudOneKey(c, d); // [P3-C11/CUR-02] HUD '1' act 15000 @0x4f854->@0x4f870: KeyPressed(0x31) -> KeyProc '1' @0x5112c
    case 0x33: return rop3HudThreeKey(c, d); // '3' QuickMenu_OnMsgOpen(1,1) (T_D_IG page 0 act 15001)
    case -16: return rop3HudMenuKey(c, d); // right softkey GameMenu_OnMsgOpen(0,1) @0x511bc
    case 0x2a: return rop3HudStarKey(c, d); // [P3-C23] '*' act 15006 -> GameFrame_KeyProc 0x2a @0x5106c
    default: return undefined;
  }
}

/**
 * @param {any} c
 * @param {number} k
 * @param {any} d
 * @returns {any}
 */
function rop3HudHeldKey(c, k, d) {
  const held = c.rop3.session._world3Key;
  if (held !== null && held !== undefined && held !== k) return 'key-held';
  if (!c.rop3RoomKeyGateOpen()) {
    if (!c.rop3.session.world3KeyDown(k, performance.now())) return 'key-held';
    d.rop3MenuKey = `hud:pending:0x${k.toString(16)}`;
    return 'queued';
  }
  return undefined;
}

/**
 * @param {any} c
 * @param {number} k
 * @returns {boolean}
 */
function rop3HudNotebookKey(c, k) {
  const shell = c.state.shell.shell;
  if (!(shell.leaf?.nb && !shell.menu && (k === 0x33 || k === 0x37 || k === 0x39))) return false;
  c.rop3NotebookKeyNative(k, `hud:0x${k.toString(16)}`);
  return true;
}

/**
 * @param {any} c
 * @param {any} d
 * @returns {any}
 */
function rop3HudMissionKey(c, d) {
  const shell = c.state.shell.shell;
  if (shell.leaf?.kind === 'mission') {
    c.rop3NotebookKeyNative(0x37, 'hud:0x37');
    return undefined;
  }
  if (shell.menu) c.rop3CloseGameMenu('hud:0x37');
  c.rop3OpenLeaf('mission', {});
  d.rop3MenuKey = 'hud:0x37:mission';
  return 'mission';
}

/**
 * @param {any} c
 * @param {any} d
 * @returns {any}
 */
function rop3HudMinimapKey(c, d) {
  const shell = c.state.shell.shell;
  if (shell.leaf?.kind === 'minimap') {
    c.rop3NotebookKeyNative(0x39, 'hud:0x39');
    return undefined;
  }
  if (shell.menu) c.rop3CloseGameMenu('hud:0x39');
  c.rop3OpenLeaf('minimap', {});
  d.rop3MenuKey = 'hud:0x39:minimap';
  return 'minimap';
}

/**
 * Room-idle only (GameFrame element): a leaf/menu owns its own touch table.
 * @param {any} c
 * @param {any} d
 * @returns {any}
 */
function rop3HudOneKey(c, d) {
  const shell = c.state.shell.shell;
  if (!shell.leaf && !shell.menu && c.rop3.session.wait === null && c.rop3RoomKeyGateOpen()) {
    const reset = c.rop3IdleCursorReset();
    d.rop3MenuKey = `hud:0x31:${reset}`;
    return reset;
  }
  d.rop3MenuKey = 'hud:0x31:gated';
  return 'gated';
}

/**
 * With the bag open the '3' key is QuickMenu_InvenKey's own close arm
 * (0x89924: Cursor_changeHandCursor + GameFrame_SetElementFunc).
 * @param {any} c
 * @param {any} d
 * @returns {any}
 */
function rop3HudThreeKey(c, d) {
  const shell = c.state.shell.shell;
  if (shell.leaf?.kind === 'item') {
    if (shell.leaf.qm) return c.rop3QmKeyNative(0x33, 'hud:0x33');
    c.rop3CloseLeaf('hud:0x33:toggle');
    return undefined;
  }
  if (shell.menu) c.rop3CloseGameMenu('hud:0x33');
  // ORIGINAL-BUG P3-S05-R2-V02: GameFrame_KeyProc @0x51108/@0x51110 pauses timers on key 0x33 BEFORE QuickMenu_OnMsgOpen @0x5111c
  c.rop3.session?.pauseRoP3Timers?.(true);
  // QuickMenu_OnMsgOpen @0x89de0..0x89df4 gates a hidden/type-2 live
  // cursor BEFORE any mutation; a gated open must not be reported as
  // an item leaf (use rop3OpenLeaf's own return value).
  const out = c.rop3OpenLeaf('item', {});
  recoverGatedItemPause(out, c.rop3.session, c.patchPolicy ?? null);
  d.rop3MenuKey = out === 'gated' ? 'hud:0x33:gated' : 'hud:0x33:item';
  if (out === 'leaf:item') return 'item';
  return undefined;
}

/**
 * Idle-only gate (GameFrame_KeyProc entry gates 0x50ef0-0x50f2c +
 * [ev+#0x1c]==0 0x4980c + [0x5c9]==0 0x49680; minigame owns its
 * own frame 0x7d0f0): refuse over dialogue/select/popup/minigame
 * or any other non-idle state. Fail CLOSED on unreadable state.
 * @param {any} c
 * @param {any} d
 * @returns {any}
 */
function rop3HudMenuKey(c, d) {
  const shell = c.state.shell.shell;
  if (shell.menu) {
    c.rop3FadeCloseGameMenu('hud:-16:toggle');
    return undefined;
  }
  let menuSnap = null;
  try { menuSnap = c.rop3.session.snapshot(); } catch { /* expected: a halted VM cannot answer the menu gate */ menuSnap = null; }
  let menuPopupOpen = false;
  try { menuPopupOpen = !!c.state.session.host?.menu?.status?.()?.popup; } catch { /* expected: menu adapter not mounted in minimal harnesses */ menuPopupOpen = true; }
  const menuAllowed = rop3MenuEntryAllows(menuSnap, {
    miniMounted: c.state.mini.active !== null && c.state.mini.active !== undefined,
    popupOpen: menuPopupOpen,
    collectionOpen: shell.collection !== null && shell.collection !== undefined,
  });
  if (!menuAllowed) {
    d.rop3MenuKey = `hud:-16:refused:${menuSnap?.wait ?? 'unknown'}`;
    return;
  }
  if (shell.leaf) c.rop3CloseLeaf('hud:-16');
  c.rop3OpenGameMenu();
  d.rop3MenuKey = 'hud:-16:gamemenu';
  return 'gamemenu';
}

/**
 * @param {any} c
 * @param {any} d
 * @returns {void}
 */
function rop3HudStarKey(c, d) {
  d.rop3MenuKey = `hud:0x2a:${c.rop3SituationKey()}`;
}

/* ============================== GameMenu seam ============================== */

/**
 * @param {any} c
 * @param {any} lx
 * @param {any} ly
 * @returns {any}
 */
function rop3MenuTap(c, lx, ly) {
  const shell = c.state.shell.shell;
  if (shell.menu) return c.rop3DeferShellTap(lx, ly);
  if (shell.leaf?.kind === 'item' && shell.leaf.qm) return c.rop3DeferQmTap(lx, ly);
  if (shell.leaf?.nb) return c.rop3DeferNbTap(lx, ly);
  if (shell.leaf) return c.rop3LeafTap(lx, ly);
  return 'none';
}

/**
 * @param {any} c
 * @param {any} key
 * @returns {any}
 */
function rop3MenuKey(c, key) {
  const shell = c.state.shell.shell;
  if (shell.leaf) return rop3LeafMenuKey(c, key);
  if (shell.menu) return rop3GameMenuKey(c, key);
  return 'none';
}

/**
 * S12-06: A latched notebook direction rejects 1/3 tab shortcuts until
 * release. CharMenu_KeyPressed 0x33ed0, KeywordMenu_KeyProc 0x6d03c,
 * TimeLine_KeyProc 0x5a0dc and SysMenu_KeyPressed 0x5975c: '1' / '3'
 * (in game, paper settled) -> GameMenu_LeftRight 0x56318 (the tab strip's
 * keyLeftRight over five tabs, then GameMenu_select).
 * @param {any} c
 * @param {any} key
 * @returns {any}
 */
function rop3LeafMenuKey(c, key) {
  const shell = c.state.shell.shell;
  const leaf = shell.leaf;
  const d = c.canvas.dataset;
  const shortcut = rop3LeafShortcut(c, shell, leaf, key, d);
  if (shortcut !== undefined) return shortcut;
  const notebook = rop3LeafNotebook(c, shell, leaf, key);
  if (notebook !== undefined) return notebook;
  if (key === 'CLR') return rop3LeafClearKey(c, shell, leaf, d);
  const byKind = rop3LeafKindKey(c, leaf, key);
  if (byKind !== undefined) return byKind;
  d.rop3MenuKey = `key:${key}`;
  return `key:${key}`;
}

/**
 * @param {any} c
 * @param {any} shell
 * @param {any} leaf
 * @param {any} key
 * @param {any} d
 * @returns {any}
 */
function rop3LeafShortcut(c, shell, leaf, key, d) {
  if (c.state.nb.hold && ['keyword', 'timeline'].includes(leaf.kind)) {
    d.rop3MenuKey = `leaf:${leaf.kind}:${leaf.nb?.view}:${key}:latched`;
    return 'latched';
  }
  if ((key === '1' || key === '3') && shell.menu && !leaf.subLeaf && !leaf.detail
    && (!leaf.nb || leaf.nb.view === leaf.kind)
    && ['char', 'sys'].includes(leaf.kind)) {
    if (isMovingPaperMot(shell.menu.paper.paperMot)) { d.rop3MenuKey = `leaf:${leaf.kind}:paper-moving`; return 'paper-moving'; }
    return c.rop3LeafLeftRight(key === '1');
  }
  if (leaf.kind === 'item' && leaf.qm) {
    return rop3NativeTableKey(c, ROP3_QM_NATIVE_KEY, key, 'leaf:item', (native, site) => c.rop3QmKeyNative(native, site));
  }
  if (leaf.kind === 'opt' && leaf.st) {
    return rop3NativeTableKey(c, ROP3_OPT_NATIVE_KEY, key, 'leaf:opt', (native, site) => c.rop3OptKeyNative(native, site));
  }
  return undefined;
}

/**
 * @param {any} c
 * @param {any} shell
 * @param {any} leaf
 * @param {any} key
 * @returns {any}
 */
function rop3LeafNotebook(c, shell, leaf, key) {
  if (leaf.nb && shell.menu && ['char', 'keyword', 'timeline'].includes(leaf.kind)) {
    return rop3NativeTableKey(c, ROP3_NB_NATIVE_KEY, key, `leaf:${leaf.kind}`, (native, site) => c.rop3NbKey(native, site));
  }
  if ((leaf.kind === 'mission' || leaf.kind === 'minimap') && leaf.nb) {
    return rop3NativeTableKey(c, ROP3_NB_NATIVE_KEY, key, `leaf:${leaf.kind}`, (native, site) => c.rop3NotebookKeyNative(native, site));
  }
  return undefined;
}

/**
 * @param {any} c
 * @param {any} table
 * @param {any} key
 * @param {string} prefix
 * @param {(native: number, site: string) => any} dispatch
 * @returns {any}
 */
function rop3NativeTableKey(c, table, key, prefix, dispatch) {
  const native = table[key];
  if (native === undefined) { c.canvas.dataset.rop3MenuKey = `${prefix}:key:${key}:none`; return 'none'; }
  return dispatch(native, `key:${key}`);
}

/**
 * Detail dismiss lands back on the list; list cancel closes the leaf
 * (in-game -> DetailMenu_Close; out-of-game collection view handles its own
 * CollMain return).
 * @param {any} c
 * @param {any} shell
 * @param {any} leaf
 * @param {any} d
 * @returns {any}
 */
function rop3LeafClearKey(c, shell, leaf, d) {
  if (leaf.detail) {
    leaf.detail = null;
    d.rop3MenuKey = 'leaf:keyword:detail-close';
    return 'detail-close';
  }
  if (leaf.kind === 'sys' && (leaf.subLeaf === 'help' || leaf.subLeaf === 'quit')) {
    if (shell.menu?.paper && isMovingPaperMot(shell.menu.paper.paperMot)) return 'paper-moving';
    return c.rop3CloseSysHelp(`leaf:sys:${leaf.subLeaf}:key:-16`);
  }
  if (leaf.kind === 'sys' && !leaf.subLeaf) {
    // SysMenu_KeyPressed 0x59608 calls GameMenu_isMovingPaperMot
    // 0x520b4 first and returns at 0x59750 while the sheet moves.
    if (shell.menu?.paper && isMovingPaperMot(shell.menu.paper.paperMot)) {
      d.rop3MenuKey = 'leaf:sys:paper-moving';
      return 'paper-moving';
    }
    return c.rop3CloseSysSheet('leaf:sys:key:-16');
  }
  return c.rop3CloseLeaf('key:CLR');
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {any} key
 * @returns {any}
 */
function rop3LeafKindKey(c, leaf, key) {
  switch (leaf.kind) {
    case 'keyword': return rop3KeywordLeafKey(c, leaf, key);
    case 'mission': return rop3MissionLeafKey(c, leaf, key);
    case 'sys': return rop3SysLeafKey(c, leaf, key);
    case 'item': return rop3ItemLeafKeyDispatch(c, leaf, key);
    default: return undefined;
  }
}

/**
 * pressUDLRKey: keyUpDownRowNoLoop 0x777fc CLAMPS (no wrap) + keyLeftRight;
 * first-row UP guard consumes at curSel <= 6.
 * @param {any} c
 * @param {any} leaf
 * @param {any} key
 * @returns {any}
 */
function rop3KeywordLeafKey(c, leaf, key) {
  const d = c.canvas.dataset;
  const isDirection = key === 'left' || key === 'right' || key === 'up' || key === 'down';
  if (isDirection && leaf.detail) {
    // [rop3-host-r4]
    if (key === 'left' || key === 'right') {
      const delta = key === 'left' ? -1 : 1;
      const ids = Array.isArray(leaf.ids) ? leaf.ids : [];
      const next = Math.max(0, Math.min(ids.length - 1, (leaf.detail.idx ?? 0) + delta));
      leaf.cursor = next;
      const detailId = c.rop3OpenKeywordDetail(leaf, next);
      return `detail:${detailId}`;
    }
    return 'detail';
  }
  if (isDirection) return rop3KeywordCursorKey(c, leaf, key, d);
  if (key === 'OK' && !leaf.detail) {
    // KeyProc -5/0x35 arm (total>0): KeywordDscMenu_OnMsgOpen(curSel).
    const ids = Array.isArray(leaf.ids) ? leaf.ids : [];
    if ((leaf.cursor ?? 0) < ids.length) return `detail:${c.rop3OpenKeywordDetail(leaf, leaf.cursor ?? 0)}`;
    return 'none';
  }
  return undefined;
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {any} key
 * @param {any} d
 * @returns {any}
 */
function rop3KeywordCursorKey(c, leaf, key, d) {
  const ids = Array.isArray(leaf.ids) ? leaf.ids : [];
  if (ids.length === 0) { d.rop3MenuKey = 'leaf:keyword:empty'; return 'none'; }
  const delta = /** @type {any} */ (ROP3_KEYWORD_DELTA)[key];
  const next = Math.max(0, Math.min(ids.length - 1, leaf.cursor + delta));
  leaf.cursor = next;
  const id = ids[next];
  const sw = c.rop3SafeSwitch(() => getSwitchKeywordRop3(c.rop3.session.game, id));
  const subject = sw !== null && sw >= 2 ? c.rop3ShellCatalog(getKeywordSubect, id) : null;
  if (subject !== null) d.rop3LeafTitle = subject;
  d.rop3LeafExtra = `cursor:${next}:id:${id}:bit:${sw}:total:${ids.length}`;
  d.rop3MenuKey = `leaf:keyword:cursor:${next}`;
  return `cursor:${next}`;
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {any} key
 * @returns {any}
 */
function rop3MissionLeafKey(c, leaf, key) {
  if (key !== 'left' && key !== 'right' && key !== 'up' && key !== 'down') return undefined;
  const d = c.canvas.dataset;
  const g = c.rop3.session.game;
  const delta = /** @type {any} */ (ROP3_MISSION_DELTA)[key];
  const next = Math.max(0, Math.min(ROP3_MISSION.total - 1, leaf.cursor + delta));
  leaf.cursor = next;
  d.rop3LeafTitle = c.rop3ShellCatalog(getMissionTitle, next) ?? d.rop3LeafTitle;
  d.rop3LeafExtra = `cursor:${next}:bit:${c.rop3SafeSwitch(() => getSwitchMissionRop3(g, next))}`;
  d.rop3MenuKey = `leaf:mission:cursor:${next}`;
  return `cursor:${next}`;
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {any} key
 * @returns {any}
 */
function rop3SysLeafKey(c, leaf, key) {
  if (leaf.subLeaf === 'quit' && leaf.yesno) return rop3SysQuitLeafKey(c, leaf, key);
  if (leaf.subLeaf === 'help') {
    const code = /** @type {any} */ (ROP3_OPT_NATIVE_KEY)[key]; // up -1, down -2, left -3, right -4, OK -5, CLR -16
    return c.rop3SysHelpKeyNative(Number.isInteger(code) ? code : 0, `key:${key}`);
  }
  if (!leaf.subLeaf && (key === 'up' || key === 'down' || key === 'OK')) return rop3SysMainLeafKey(c, leaf, key);
  return undefined;
}

/**
 * QuitGame_KeyPressed 0x59284: ignored while the paper moves; LEFT/RIGHT
 * toggle _isYesNoLSel + changeCMCursorEff(0, 2) (0x593d8/0x593f0);
 * OK on 예 -> LoadFrame_setLoadWhat(5) (0x59438), on 아니오 -> back.
 * @param {any} c
 * @param {any} leaf
 * @param {any} key
 * @returns {any}
 */
function rop3SysQuitLeafKey(c, leaf, key) {
  const d = c.canvas.dataset;
  if (c.state.shell.shell.menu?.paper && isMovingPaperMot(c.state.shell.shell.menu.paper.paperMot)) return 'paper-moving';
  if (key === 'left' || key === 'right') {
    leaf.yesno = { ...leaf.yesno, isYesNoLSel: leaf.yesno.isYesNoLSel ? 0 : 1 };
    leaf.cm = { action: 2, cell: 0 };
    d.rop3MenuKey = `leaf:sys:quit:move:${leaf.yesno.isYesNoLSel ? 0 : 1}`;
    return 'quit:move';
  }
  if (key === 'OK') {
    if (leaf.yesno.isYesNoLSel) {
      c.rop3StageQuitToMainMenu();
      return 'closed';
    }
    c.rop3CloseSysHelp('leaf:sys:quit:no');
    return 'quit:no';
  }
  return 'quit:none';
}

/**
 * SysMenu_KeyPressed 0x59600: ignored while the paper moves (0x59608);
 * UP/DOWN -> MenuFrame_keyUpDown (shiftRow, wraps over the four rows) +
 * changeCMCursorEff(0, 0) (0x59798); OK -> SysMenu_select.
 * @param {any} c
 * @param {any} leaf
 * @param {any} key
 * @returns {any}
 */
function rop3SysMainLeafKey(c, leaf, key) {
  const d = c.canvas.dataset;
  if (c.state.shell.shell.menu?.paper && isMovingPaperMot(c.state.shell.shell.menu.paper.paperMot)) {
    d.rop3MenuKey = 'leaf:sys:paper-moving';
    return 'paper-moving';
  }
  if (key === 'OK') return c.rop3SysActivate(leaf.cursor ?? 0);
  const next = ((leaf.cursor ?? 0) + (key === 'up' ? 3 : 1)) % 4;
  leaf.cursor = next;
  leaf.cm = { action: 0, cell: 0 };
  d.rop3MenuKey = `leaf:sys:cursor:${next}`;
  return `cursor:${next}`;
}

/**
 * I1 item path (src/game/rop3/items3.js). The KEY->intent table is the
 * shell-convenience mapping (the native item-leaf confirm entry past the
 * 8-state machine 0x89b6c is UNLOCATED); every word the intents execute is
 * the pinned native chain. Tables (mix/recipe/disasm rows) resolve HERE from
 * the served content and go down to the drivers — an absent table refuses
 * per publish, never guesses.
 * @param {any} c
 * @param {any} leaf
 * @param {any} key
 * @returns {any}
 */
function rop3ItemLeafKeyDispatch(c, leaf, key) {
  const d = c.canvas.dataset;
  const g = c.rop3.session.game;
  const bag = Array.isArray(g.itemSlots) ? g.itemSlots : [];
  const want = rop3ItemLeafKey(key, {
    cursor: leaf.cursor ?? 0, bagLength: bag.length, armedSlot: leaf.armedSlot ?? null,
  });
  leaf.cursor = want.nextCursor;
  switch (want.intent) {
    case 'move': return rop3ItemLeafMove(c, want, bag, leaf, d);
    case 'use': return rop3ItemLeafUse(c, want, bag, leaf, d);
    case 'merge': return rop3ItemLeafMerge(c, want, bag, leaf, d);
    case 'disasm': return rop3ItemLeafDisasm(c, want, bag, leaf, d);
    case 'transfer': return rop3ItemLeafTransfer(c, want, bag, d);
    default: break;
  }
  d.rop3MenuKey = `leaf:item:key:${key}`;
  return `key:${key}`;
}

/**
 * @param {any} c
 * @param {any} want
 * @param {any[]} bag
 * @param {any} leaf
 * @param {any} d
 * @returns {any}
 */
function rop3ItemLeafMove(c, want, bag, leaf, d) {
  const nm = c.state.art.itemData?.itemById.get(bag[want.slot])?.name ?? null;
  if (nm !== null) d.rop3LeafTitle = nm;
  d.rop3LeafExtra = `cursor:${want.slot}:bag:${bag.length}:armed:${leaf.armedSlot ?? 'none'}`;
  d.rop3MenuKey = `leaf:item:cursor:${want.slot}`;
  return `cursor:${want.slot}`;
}

/**
 * @param {any} c
 * @param {any} want
 * @param {any[]} bag
 * @param {any} leaf
 * @param {any} d
 * @returns {any}
 */
function rop3ItemLeafUse(c, want, bag, leaf, d) {
  try {
    c.rop3.session.confirmItemUseSlot(want.slot);
    leaf.armedSlot = want.slot;
    d.rop3LeafExtra = `use:${want.slot}:type:${bag[want.slot]}:armed:cursor1`;
    d.rop3MenuKey = `leaf:item:use:${want.slot}`;
    return 'use';
  } catch (error) {
    /* expected: the item driver refuses an illegal use */
    d.rop3MenuKey = `leaf:item:refuse:use:${String(/** @type {any} */ (error)?.message ?? error).slice(0, 160)}`;
    return 'refuse';
  }
}

/**
 * @param {any} c
 * @param {any} want
 * @param {any[]} bag
 * @param {any} leaf
 * @param {any} d
 * @returns {any}
 */
function rop3ItemLeafMerge(c, want, bag, leaf, d) {
  const heldType = bag[want.held];
  const mix = c.state.art.itemData?.itemById.get(heldType)?.mix;
  if (!Array.isArray(mix)) {
    d.rop3MenuKey = 'leaf:item:refuse:merge-nodata';
    d.rop3LeafExtra = `merge:${want.held}+${want.slot}:no-mix-table`;
    return 'refuse';
  }
  const rows = mix.map((recipeId) => {
    const recipe = Number.isInteger(recipeId) && recipeId >= 0
      ? c.state.art.itemData.recipeById.get(recipeId) : null;
    return recipe ? { in0: recipe.in0, in1: recipe.in1, results: [recipe.result0, recipe.result1] } : null;
  });
  try {
    const out = c.rop3.session.confirmItemMerge(want.held, want.slot, rows);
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
    /* expected: the item driver refuses a malformed merge pair */
    d.rop3MenuKey = `leaf:item:refuse:merge:${String(/** @type {any} */ (error)?.message ?? error).slice(0, 160)}`;
    return 'refuse';
  }
}

/**
 * @param {any} c
 * @param {any} want
 * @param {any[]} bag
 * @param {any} leaf
 * @param {any} d
 * @returns {any}
 */
function rop3ItemLeafDisasm(c, want, bag, leaf, d) {
  const type = bag[want.slot];
  const dis = c.state.art.itemData?.itemById.get(type)?.disAsm;
  const row = Number.isInteger(dis) && dis >= 0 ? c.state.art.itemData.disasmById.get(dis) : null;
  if (!row) {
    d.rop3MenuKey = 'leaf:item:refuse:disasm-norow';
    d.rop3LeafExtra = `disasm:${want.slot}:no-row`;
    return 'refuse';
  }
  try {
    const out = c.rop3.session.confirmItemDisassemble(want.slot, { id: row.id, parentItem: type, outputs: [...row.outputs] });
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
    /* expected: the item driver refuses an illegal disassembly */
    d.rop3MenuKey = `leaf:item:refuse:disasm:${String(/** @type {any} */ (error)?.message ?? error).slice(0, 160)}`;
    return 'refuse';
  }
}

/**
 * PassKey 0x89364 passes the ARMED item to the next character — the keypad
 * table (0x893dc, PROVISIONAL context) does not pin which key/which "next":
 * +1 over the 5-char bank is the SHELL mapping, labelled as such; a disarmed
 * use takes the pinned fail sink (notice 0, 0x89390) with no m2.
 * @param {any} c
 * @param {any} want
 * @param {any[]} bag
 * @param {any} d
 * @returns {any}
 */
function rop3ItemLeafTransfer(c, want, bag, d) {
  const g = c.rop3.session.game;
  const nextChar = ((g.useDataChar ?? 0) + 1) % 5;
  try {
    const out = c.rop3.session.confirmItemTransfer(nextChar);
    if (out.transferred) {
      d.rop3LeafExtra = `passed:${g.useData[0]}->char${nextChar}:m2`;
      d.rop3MenuKey = `leaf:item:transfer:${nextChar}`;
      return 'transfer';
    }
    d.rop3LeafExtra = `transfer-notice:${out.notice}`; // disarmed sink @0x89390 (r0=0)
    d.rop3MenuKey = 'leaf:item:transfer-sink';
    return 'transfer-sink';
  } catch (error) {
    /* expected: the item driver refuses an illegal transfer */
    d.rop3MenuKey = `leaf:item:refuse:transfer:${String(/** @type {any} */ (error)?.message ?? error).slice(0, 160)}`;
    return 'refuse';
  }
}

/**
 * [p3-G3] gamemenu-digit-aliases-and-cancel-guard — GameMenu_KeyPressed
 * 0x563a8 gates the digit aliases on _isTouchPhone 0xb3357:
 * 0x563b0 loads GOT slot 0xc8c (0xa758c, R_ARM_RELATIVE addend
 * 0xb3357), 0x563bc `ldrb r3,[r3]` and 0x563c0 `cmp r3,#0; bne
 * 0x563dc` SKIP the '1'->LEFT (0x563c8 `cmp r0,#0x31; mvneq r0,#2`)
 * and '3'->RIGHT (0x563d4 `cmp r0,#0x33; beq 0x56544 mvn r0,#3`)
 * remaps. The byte is 1 on this build: MainFrame_IsTouchPhone
 * 0x6da7c is `mov r0,#1; bx lr` and MainFrame_Initialize stores it
 * at 0x6e6ec (`.bss` 0xb3357 is zero until then); onStartApp
 * 0x84eec calls MainFrame_Initialize unconditionally. With the gate
 * set, the jump table 0x563ec (index key+0x10) sends 0x31 (idx 0x41
 * 0x564f0) and 0x33 (idx 0x43 0x564f8) to `b 0x5651c` = return:
 * the digits are INERT on the strip. LEFT(-3)/RIGHT(-4) and the
 * keypad 0x34/0x36 still run the tab arm 0x56548; it guards the
 * close-transition first: 0x56550 `ldrsb r3,[G]; 0x56554 cmp #2;
 * 0x56558 beq 0x5651c return` — a tab key is refused while the
 * paper flips (state 2). CANCEL 0x56508 keeps the SAME guard
 * (0x56514 `cmp r3,#2`; equal -> 0x5651c pop REFUSED; else 0x565a8
 * changeGmUiState(2) + [G]:=0 = the close).
 * @param {any} c
 * @param {any} key
 * @returns {any}
 */
function rop3GameMenuKey(c, key) {
  const menu = c.state.shell.shell.menu;
  const d = c.canvas.dataset;
  if (key === 'CLR') {
    if (menu.ui.gmUiState === 2) {
      d.rop3MenuKey = 'refuse:state2';
      return 'refuse:state2';
    }
    return c.rop3FadeCloseGameMenu('key:CLR');
  }
  // [S12-11] GameMenu_KeyPressed @0x563b8-@0x563c4: _isTouchPhone != 0 skips
  // 1/3 tab shortcuts on the main strip; only left/right navigate tabs.
  if (key === 'left' || key === 'right') {
    return c.rop3GameMenuLeftRight(key === 'right');
  }
  if (key === '1' || key === '3') {
    // _isTouchPhone == 1: no remap, table @0x564f0/@0x564f8 -> @0x5651c return.
    d.rop3MenuKey = `key:${key}:dropped`;
    return `key:${key}:dropped`;
  }
  if (key === 'OK') return c.rop3OpenTabLeaf(menu.tab);
  d.rop3MenuKey = `key:${key}`;
  return `key:${key}`;
}

/* ============================ host context bag ============================= */

/**
 * @param {any} c
 * @returns {any}
 */
function rop3HostMapper(c) {
  return {
    /**
     * @param {number} clientX
     * @param {number} clientY
     * @returns {any}
     */
    toLogical(clientX, clientY) {
      if (typeof c.eventLogicalPoint === 'function') {
        return c.eventLogicalPoint({ clientX, clientY }, LOGICAL_WIDTH, LOGICAL_HEIGHT, { surface: c.canvas, packId: 3 });
      }
      const rect = c.canvas.getBoundingClientRect?.();
      if (!rect || !rect.width || !rect.height) return null;
      if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
      return clampTouchToFrame(
        ((clientX - rect.left) * 240) / rect.width,
        ((clientY - rect.top) * 400) / rect.height,
      );
    },
  };
}

/**
 * Title_Render 0x3ff88 (paint + one frame step per tick) and
 * Title_KeyPressed 0x3ff44 (motion-byte dispatch).
 * @param {any} c
 * @returns {any}
 */
function rop3TitleNative(c) {
  return {
    paint: () => rop3PaintTitle(c),
    /** @param {any} code */
    key: (code) => rop3TitleNativeKey(c, code),
    /** @param {any} curSel */
    paintMenu: (curSel) => rop3PaintMainMenu(c, curSel), // MainMenu_Render @0x70c4c
    /** @param {any} full */
    resetMenu: (full) => c.rop3.resetMainMenu(full),
    /** @param {any} curSel */
    menuMoved: (curSel) => c.rop3.mainMenuMoved(curSel),
    /** @param {any} curSel @param {any} mainSel @param {any} labels */
    paintStart: (curSel, mainSel, labels) => c.rop3.paintStartMenu(curSel, mainSel, labels), // StartMenu_Render @0x8ebb8
    openStart: (fresh = true) => c.rop3.openStartMenu(fresh, { skipAnim: () => c.rop3OptionCells()[8] === 1 }),
    startMoved: () => c.rop3.startMenuMoved(),
    startReady: () => c.rop3.startMenuReady(),
    // StartMenu_RenderCommon @0x8e9e0 / RestartQ_Render @0x8e590 /
    // RestartSaved_Render @0x8e42c / InitComp_Render @0x8e384: the native
    // confirmation frames over the same backdrop/paper/title art.
    /** @param {any} kind */
    openConfirm: (kind) => c.rop3.openStartConfirm(kind),
    /** @param {any} options */
    paintConfirm: (options) => c.rop3.paintStartConfirm(options),
    /** @param {any} yesNoSel @param {any} yes @param {any} no @param {any} prompt */
    paintQuit: (yesNoSel, yes, no, prompt) => c.rop3.paintQuitMenu(yesNoSel, yes, no, prompt), // QuitMenu_Render @0x6f8fc
    openQuit: (fresh = true) => c.rop3.openQuitMenu(fresh, { skipAnim: () => c.rop3OptionCells()[8] === 1 }),
    quitMoved: () => c.rop3.quitMenuMoved(),
    quitReady: () => c.rop3.quitMenuReady(),
  };
}

/**
 * Title_Render 0x3ff88: SM_PlayBg(1) 0x402b4 runs BEFORE drawing graphics;
 * the caller drains the title audio intents at both pre-draw and post-paint.
 * @param {any} c
 * @returns {Promise<any>}
 */
async function rop3PaintTitle(c) {
  if (typeof c.rop3.titlePreDrawAudio === 'function') {
    c.rop3.titlePreDrawAudio();
    rop3DrainTitleAudio(c);
  }
  const r = await c.rop3.paintTitle();
  rop3DrainTitleAudio(c);
  return r;
}

/**
 * @param {any} c
 * @returns {void}
 */
function rop3DrainTitleAudio(c) {
  for (const intent of c.rop3.drainTitleAudio()) {
    if (intent.play === 'bgm') rop3TitleAudioIntent(c, 'enter');
    else if (intent.stop === 'bgm') rop3TitleAudioIntent(c, 'exit');
  }
}

/**
 * @param {any} c
 * @param {number} code
 * @returns {any}
 */
function rop3TitleNativeKey(c, code) {
  const r = c.rop3.titleKey(code);
  for (const intent of c.rop3.drainTitleAudio()) {
    if (intent.stop === 'bgm') rop3TitleAudioIntent(c, 'exit');
  }
  return r;
}

/**
 * @param {any} c
 * @param {string} phase
 * @returns {void}
 */
function rop3TitleAudioIntent(c, phase) {
  try { c.state.session.host.audio.handle({ type: 'title', phase }); } catch (error) { /* expected: title audio cue is best-effort */ c.canvas.dataset.rop3AudioDrainError = String(/** @type {any} */ (error)?.message ?? error); }
}

/**
 * MainMenu_OnMsgOpen 0x712e0: MainMenu_loadRes 0x712f8 finishes BEFORE
 * SM_loadBgSoundClip(0) 0x71304 and LoadFrame_Finalize's SM_PlayBg(1)
 * 0x6d864. The deferred fresh open is consumed at that loader-completion
 * seam, never while menu art is still loading.
 * MainFrame_HideNotify 0x6e5f4 stops the timer 0x6e624 and tails
 * SM_StopSound 0x8a434: a hide landing mid-load keeps the deferred open
 * pending for the next visible menu frame instead of playing while hidden;
 * an obsolete boot or owner discards it.
 * @param {any} c
 * @param {number} curSel
 * @returns {any}
 */
function rop3PaintMainMenu(c, curSel) {
  return c.rop3.paintMainMenu(curSel, { onArtReady: () => rop3OpenMainMenuAudio(c) });
}

/**
 * @param {any} c
 * @returns {void}
 */
function rop3OpenMainMenuAudio(c) {
  if (!c.state.session.pendingMainMenuAudio) return;
  const bootCurrent = typeof c.gate === 'undefined' || typeof c.token === 'undefined' || c.gate.isCurrent(c.token);
  if (!bootCurrent) { c.state.session.pendingMainMenuAudio = false; return; }
  if (c.state.frame.appHidden) return;
  if (c.state.session.titleObserved !== 'menu') { c.state.session.pendingMainMenuAudio = false; return; }
  c.state.session.pendingMainMenuAudio = false;
  try { c.state.session.host.audio.handle({ type: 'menu', menu: 'main', phase: 'open' }); } catch (error) { /* expected: deferred main-menu audio is best-effort */ c.canvas.dataset.rop3AudioDrainError = String(/** @type {any} */ (error)?.message ?? error); }
}

/**
 * [p3-G3] the select surface's LIVE inputs (never baked).
 * deviceSize/deviceCenter are the _lcdG halfwords (the canvas backing store
 * IS this port's live display word — boot.paintDialogue and the band painter
 * read it the same way); selectM is Map_getShowY 0x72378 (the live view the
 * renderer paints with); selectFrameNo is the pump's 50 ms-slice blink twin
 * feeding the clock's 0x11 gate (0x420d0 frameNo%10<=4); paintAssets carries
 * the i/MGR_GUI gbm children (record 82, manifest order — children 17/18 are
 * the clock digit cells 0x11/0x12 per .analysis/rop3/select-paint-build.md).
 * @param {any} c
 * @returns {any}
 */
function rop3SelectInputs(c) {
  return {
    deviceSize: () => ({ W: c.canvas.width, H: c.canvas.height }),
    deviceCenter: () => ({ CX: c.canvas.width >> 1, CY: c.canvas.height >> 1 }),
    selectM: () => (c.state.world.nav && c.state.world.nav.mapId === c.rop3.session.mapId ? c.state.world.nav.view.showY : null),
    selectFrameNo: () => c.state.frame.selectFrameNo,
    paintAssets: () => ({
      font: c.state.art.hostArt?.font ?? null,
      clockBank: c.state.art.hostArt?.banks?.['i/MGR_GUI'] ?? null,
      // [rop3-parity-select] the check sprite (MenuFrame_drawCMEff) and the
      // STimer digit sheet (i/IMG_STIMER, GM_LoadImage @0x42a64)
      /** @param {any} ctx2d @param {any} op */
      cmEff: (ctx2d, op) => c.rop3.drawSelectCMEff?.(ctx2d, op),
      stimerImage: c.rop3StimerImage(),
    }),
    /** @param {any} action */
    selectCmEff: (action) => c.rop3.selectCmEff?.(action),
    // [p3-G3] quicksave-done-width-baked: the done-popup width is the live
    // lcdW halfword (@0x53264 `ldrsh r2,[r3,#0x4c]`), read through the
    // canvas display word by the saves adapter's QuickSave machine.
    lcdWidth: () => c.canvas.width,
  };
}

/**
 * @param {any} c
 * @returns {any}
 */
function rop3SysDispatch(c) {
  return {
    getCurrentSysRow: () => {
      const shell = c.state.shell.shell;
      return shell?.leaf?.kind === 'sys' ? (shell.leaf.cursor ?? 0) : 1;
    },
    /** @param {any} args */
    onSysDispatchKey: ({ key, point, step }) => rop3SysDispatchKey(c, key, point, step),
  };
}

/**
 * @param {any} c
 * @param {any} key
 * @param {any} point
 * @param {any} step
 * @returns {any}
 */
function rop3SysDispatchKey(c, key, point, step) {
  const shell = c.state.shell.shell;
  if (!shell?.leaf || shell.leaf.kind !== 'sys') return undefined;
  const leaf = shell.leaf;
  // Step 1: SysMenu_checkTouchPoint @0x55dd0: any point in (0, 0, 240, 400)
  // injects -5 (OK) via MainFrame_KeyPressed, calling SysMenu_select(leaf.cursor).
  if (step === 1 || key === 'OK') {
    const cur = leaf.cursor ?? 0;
    if (cur === 1) {
      c.state.session.host.saves.handleKey('OK');
      return 'sys:save:close';
    }
    return c.rop3SysActivate(cur);
  }
  // Step 0: SysMenu_checkTouchPoint @0x55d30..@0x55dc8:
  if (step === 0 && point) {
    const act = point.act;
    if (act >= 15005 && act <= 15008) return rop3SysPointRow(c, leaf, act);
    if (act === 15004) {
      return c.state.session.gameStarted
        ? c.rop3CloseSysSheet('leaf:sys:tap:-16')
        : c.rop3DetailMenuClose('leaf:sys:close');
    }
    if (act >= 15000 && act <= 15003) return rop3SysPointTab(c, act);
  }
  return undefined;
}

/**
 * @param {any} c
 * @param {any} leaf
 * @param {number} act
 * @returns {any}
 */
function rop3SysPointRow(c, leaf, act) {
  const r = act - 15005;
  if (r !== (leaf.cursor ?? 0)) {
    leaf.cursor = r;
    leaf.cm = { action: 0, cell: 0 };
    c.canvas.dataset.rop3MenuKey = `leaf:sys:cursor:${r}`;
    return `cursor:${r}`;
  }
  return c.rop3SysActivate(r);
}

/**
 * @param {any} c
 * @param {number} act
 * @returns {any}
 */
function rop3SysPointTab(c, act) {
  if (c.state.shell.shell.menu) {
    const self = 4;
    const idx = act - 15000;
    const tab = idx < self ? idx : idx + 1;
    c.state.shell.shell.menu.tab = tab;
    c.state.shell.shell.menu.box.tab = tab;
    c.canvas.dataset.rop3MenuTab = String(tab);
    return c.rop3OpenTabLeaf(tab);
  }
  return c.rop3PreGameSelectTab(act - 15000, `tap:${act}`);
}

/**
 * Browser audio element for one adapter voice. Prefer the injected window's
 * Audio constructor; return null when the host exposes no media element.
 * @param {any} c
 * @param {string} src
 * @returns {any}
 */
function rop3CreatePlayer(c, src) {
  const AudioCtor = c.win?.Audio ?? (typeof Audio === 'function' ? Audio : null);
  return typeof AudioCtor === 'function' ? new AudioCtor(src) : null;
}

/**
 * Adapter host-context bag (read lazily so the boot sequence can fill it).
 * @param {any} c
 * @param {any} session
 * @returns {any}
 */
function buildRop3HostCtx(c, session) {
  return {
    ctx: c.renderer.ctx,
    canvas: c.canvas,
    /** @param {any} key @param {any} value */
    publish: (key, value) => { try { c.canvas.dataset[key] = String(value); } catch { /* expected: detached node */ } },
    mapper: rop3HostMapper(c),
    gameTickMs: 50,
    now: () => c.rop3WallNow(),
    content: () => c.state.art.content,
    endSections: c.rop3.session.endSections,
    assets: () => c.state.art.hostArt,
    touch: () => c.state.art.touchLayouts,
    hudTouch: () => c.state.art.touchLayouts?.['td/T_D_IG'] ?? null,
    siteBase: siteBaseFromUrl(typeof location !== 'undefined' ? location.href : '/'),
    /** @param {any} src */
    createPlayer: (src) => rop3CreatePlayer(c, src),
    session,
    titleNative: rop3TitleNative(c),
    ...rop3SelectInputs(c),
    ...rop3SysDispatch(c),
    policy: c.patchPolicy ?? null,
  };
}

/* =============================== run driver ================================ */

/**
 * @param {any} c
 * @returns {void}
 */
function rop3ClearRunFx(c) {
  c.state.session.fx.seen = 0;
  c.state.session.fx.lastMap = undefined;
  c.state.session.leaveFxSeen = 0;
  c.state.session.pendingMainMenuHandoff = null;
}

/**
 * @param {any} c
 * @returns {void}
 */
function rop3WipeProfileEndings(c) {
  c.rop3.session.profile.endings = new Array(c.rop3.session.profile.endings?.length ?? 4).fill(0);
  // writeFreshRun commits this reset together with kg_h, even on a storage fault.
}

/**
 * initDGameData/initKGameData/EventMgr_initValue (resetRoP3Run); modes 0/3
 * also zero the ending bank (0x4d67c str _switchEnd) — the port's endings
 * owner is profile.endings + its envelope, so both are wiped (options kept:
 * the "op" record is separate).
 * @param {any} c
 * @param {boolean} wipeMeta
 * @returns {void}
 */
function rop3ResetRun(c, wipeMeta) {
  c.rop3MissionPopDrain(); // keep pushes made by the old run (the queue outlives runs)
  c.rop3.session.resetRoP3Run();
  // GameFrame_PlaytimeInit @0x4f79c clears only the 64-bit _lPlayTime
  // bank; the +0x68 pause latch survives the reset (loadDataType mode 0
  // never pauses: writeFreshRun folds without pausing).
  c.state.frame.playClock.runMs = 0;
  rop3ClearRunFx(c);
  if (wipeMeta) rop3WipeProfileEndings(c);
}

/**
 * GameData_loadDataType mode 2 0x4e950 runs initDGameData 0x4d87c, which
 * never writes GameFrame+0x68: the pause latch banked by GameMenu_OnMsgOpen
 * 0x59198 survives QuitGame and loader5. Only the bank is re-stamped by
 * PlaytimeStart 0x4fd30 on the way into lw3.
 * @param {any} c
 * @returns {void}
 */
function rop3ReinitRun(c) {
  c.rop3MissionPopDrain();
  c.rop3.session.resetRoP3Run();
  c.state.frame.playClock.runMs = 0;
  resetRop3PlayClockPause(c.state.frame.playClock, c.patchPolicy ?? null);
  rop3ClearRunFx(c);
}

/**
 * @param {any} c
 * @param {any} session
 * @param {any} host
 * @returns {any}
 */
function buildRop3RunDriver(c, session, host) {
  return createRoP3RunDriver({
    session,
    saves: host.saves,
    // A failed restart may already have cleared the in-memory gameplay bank.
    // Reload the last committed save before accepting a new title action.
    /** @param {any} message */
    onSaveError: (message) => c.shell?.showFrameError?.(message),
    // [P3-S21-10] StartMenu_select only installs lw3 (@0x8ee28); the next
    // host frame runs LoadFrame_Process and its Render (see stageRoP3Opening).
    newGame: () => c.stageRoP3Opening(),
    /** @param {any} args */
    resetRun: ({ wipeMeta } = {}) => rop3ResetRun(c, wipeMeta === true),
    dgReinit: () => rop3ReinitRun(c),
    audio: host.audio,
    title: host.title,
  });
}

/* ============================== session object ============================= */

/**
 * @param {any} c
 * @returns {any}
 */
function rop3TitleSeam(c) {
  return {
    // ---- title seam (host-side actions) ----
    /** @param {any} target */
    titleActivate: (target) => rop3TitleActivate(c, target),
    titleHasSave: () => c.state.session.host.saves.hasRunSave(),
    titleStartMenuInit: () => rop3TitleStartMenuInit(c),
    titleReadData: () => rop3TitleReadData(c),
    /** @param {any} phase @param {any} opts */
    titleOnPhase: (phase, opts) => rop3TitleOnPhase(c, phase, opts),
    titleTouchSfx: (id = 0) => rop3TitleTouchSfx(c, id),
  };
}

/**
 * [SB-19] front surfaces + NetMenu (createRoP3FrontAdapter).
 * @param {any} c
 * @returns {any}
 */
function rop3FrontSeam(c) {
  return {
    frontPaper: () => rop3FrontPaper(c),
    /** @param {any} kind */
    frontAudio: (kind) => rop3FrontAudio(c, kind),
    /** @param {any} to @param {any} arg */
    frontExit: (to, arg = 0) => c.rop3CloseFront(to, arg),
    frontCashBank: () => rop3FrontCashBank(c),
    frontRankLoad: () => rop3FrontRankLoad(c),
    frontRankLive: () => rop3FrontRankLive(c),
    frontKgExists: () => rop3FrontKgExists(c),
    frontMainSel: () => rop3FrontMainSel(c),
    frontResetMainFrame: () => c.rop3.resetMainFrame(),
    netPurchaseBank: () => {
      const itemSlots = c.state.session.host.front.cashBag();
      return { itemSlots, readFailed: itemSlots === null };
    },
  };
}

/**
 * @param {any} c
 * @returns {any}
 */
function rop3SavesSeam(c) {
  return {
    // ---- saves seam ----
    saveGameState: () => rop3SaveGameState(c),
    saveProfileState: () => c.rop3.session.exportProfile(),
    /** @param {any} decoded @param {any} options */
    installRunSave: (decoded, options) => rop3InstallRunSave(c, decoded, options),
    // [P3-C35] loadDataType modes 0/3 @0x4e99c-@0x4e9a0: the fresh run opens with the
    // stored collection items (saves.freshRunBag), before writeFreshRun saves the trio.
    /** @param {any} slots */
    installFreshRunBag: (slots) => { c.rop3.session.game.itemSlots = Array.isArray(slots) ? [...slots] : []; },
  };
}

/**
 * @param {any} c
 * @returns {any}
 */
function rop3TerminalSeam(c) {
  return {
    // ---- terminal (gameover/credits) blocking waits ----
    gameoverId: () => rop3GameoverId(c),
    gameoverWait: () => c.rop3.terminalWaits.gameover,
    gameoverFlushEndings: () => rop3GameoverFlushEndings(c),
    gameoverCollectionSave: () => rop3GameoverCollectionSave(c),
    gameoverResolve: () => c.rop3.session.resolveGameOver(),
    creditsText: () => c.state.art.content?.textBanks?.['t/T_S']?.entries?.[0] ?? null,
    creditsWait: () => c.rop3.terminalWaits.credits,
    creditsFinished: () => { c.canvas.dataset.rop3CreditsFinished = '1'; },
    /* EventMgr_freeStaff @0x46120: the credits surface frees the VM park
     *  (op30) so the interpreter resumes the staff-roll chunk tail. */
    creditsResolve: () => c.rop3.session.resolveCredits(),
    onMsgEvent: (type = 4) => rop3OnMsgEvent(c, type),
  };
}

/**
 * @param {any} c
 * @returns {any}
 */
function rop3SelectSeam(c) {
  return {
    // ---- [p3-G3] select surface seam (the select adapter's ONLY calls) ----
    selectState: () => rop3SelectState(c),
    /** @param {any} delta */
    selectShift: (delta) => rop3SelectShift(c, delta),
    /** @param {any} nowMs */
    selectTimerStart: (nowMs) => rop3SelectTimerStart(c, nowMs),
    /** @param {any} row @param {any} occurrenceId @param {any} via */
    selectConfirm: (row, occurrenceId, via) => rop3SelectConfirm(c, row, occurrenceId, via),
    selectBack: () => rop3SelectBack(c),
  };
}

/**
 * @param {any} c
 * @returns {any}
 */
function rop3RunStateSeam(c) {
  return {
    // ---- [p3-G3] no-incsavecnt-on-save: GameData_incSaveCnt @0x4f0fc ----
    // The manual saveType(0) arm runs it BEFORE the writes (saves.js
    // saveRun); the scripted saveType(3) arm never does.
    incSaveCnt: () => incSaveCntRoP3(c.rop3.session.game),
    isNoSave: () => rop3IsNoSave(c),
    manualSaveBlockedBy: () => rop3ManualSaveBlockedBy(c),
    foldPlaytimeForSave: (opts = true) => rop3FoldPlaytimeForSave(c, opts),
    stepMainFrame: () => c.rop3.stepMainFrame?.(),
    mainFrameNo: () => c.rop3.mainFrameNo?.(),
  };
}

/**
 * @param {any} c
 * @returns {any}
 */
function rop3MinigameSeam(c) {
  return {
    // ---- minigame mount seam (minigames/index.js ctx + resolveMinigame) ----
    /** @param {any} slot */
    minigameCreateCtx: (slot) => rop3MinigameCreateCtx(c, slot),
    /** @param {any} pack */
    minigameResolve: (pack) => c.rop3.session.resolveMinigame(pack),
    /** @param {any} deltaMs */
    minigameAdvanceClock: (deltaMs) => rop3MinigameAdvanceClock(c, deltaMs),
    /** @param {any} deltaMs */
    minigameBankClock: (deltaMs) => rop3MinigameBankClock(c, deltaMs),
    /** @param {any} flag @param {any} options */
    pauseRoP3Timers: (flag, options) => rop3PauseTimers(c, flag, options),
  };
}

/**
 * @param {any} c
 * @returns {any}
 */
function rop3HudSeam(c) {
  return {
    // ---- HUD band input seam: the synthetic key is published AND the three
    // ---- owned leaves open (GameFrame_KeyProc @0x50ed8 contract) ----
    /** @param {any} key @param {any} point */
    hudKey: (key, point = null) => rop3HudKey(c, key, point),
    /** The KeyProc arms themselves (run from the frame processor). */
    /** @param {any} key */
    hudKeyArm: (key) => rop3HudKeyArm(c, key),
  };
}

/**
 * @param {any} c
 * @returns {any}
 */
function rop3MenuSeam(c) {
  return {
    // ---- in-game GameMenu seam (the menu adapter's ONLY session calls) ----
    /** @param {any} lx @param {any} ly */
    menuTap: (lx, ly) => rop3MenuTap(c, lx, ly),
    /** @param {any} key */
    menuKey: (key) => rop3MenuKey(c, key),
  };
}

/**
 * [rop3-host-r4] collection hub seam (the collection adapter's ONLY session call).
 * @param {any} c
 * @returns {any}
 */
function rop3CollectionSeam(c) {
  return {
    /** @param {any} act @param {any} extra */
    collectionActivate: (act, extra = {}) => {
      // The hub's taps / keys run the native CollMain machine in the host
      // (rop3CollKey / handleRoP3CollectionTap); the adapter seam forwards
      // its key into the same element.
      if (!c.state.shell.shell.collection) return 'none';
      return Number.isInteger(extra.key) ? c.rop3CollKey(extra.key, `seam:${act}`) : 'none';
    },
  };
}

/**
 * The ONE session seam: every call into the live VM goes through this object.
 * A method the refactor has not exposed throws a greppable
 * `rop3 host seam MISSING`.
 * @param {any} c
 * @returns {any}
 */
function buildRop3SessionObj(c) {
  return {
    ...rop3TitleSeam(c),
    ...rop3FrontSeam(c),
    ...rop3SavesSeam(c),
    ...rop3TerminalSeam(c),
    ...rop3SelectSeam(c),
    ...rop3RunStateSeam(c),
    ...rop3MinigameSeam(c),
    ...rop3HudSeam(c),
    ...rop3MenuSeam(c),
    ...rop3CollectionSeam(c),
  };
}

/* ================================= factory ================================= */

/**
 * Install the Pack-3 session bridge (session object, host context, adapter
 * set, run driver, quick-save request) on the shared host context `c`.
 * @param {any} c
 * @returns {{ sessionObj: any, hostCtx: any, host: any, runDriver: any }}
 */
export function createRop3SessionBridgeHost(c) {
  if (typeof c.patchOn !== 'function') {
    c.patchOn = c.patchPolicy ? createRoP3PatchGate(c.patchPolicy) : () => false;
  }
  const sessionObj = buildRop3SessionObj(c);
  const hostCtx = buildRop3HostCtx(c, sessionObj);
  c.state.session.sessionObj = sessionObj;
  c.state.session.hostCtx = hostCtx;
  const host = createRoP3HostAdapters(hostCtx);
  c.state.session.host = host;
  attachRoP3HostPolicyHelpers(host, c.patchOn ?? (() => false), () => c.rop3OptionCells(), ROP3_OPTION_SPEED, () => c.state.shell.shell, {
    getStarted: () => c.state.session.gameStarted,
    getFramePeriod: () => c.state.frame.periodMs,
  });
  c.rop3BindManualSaveTouch?.();
  // GameData_getCashSwitch(0) @0x4cf68 -> Cursor_initValue @0x372d8-@0x372fc:
  // the c_d cash lane (event-notice purchase switch 0 = 1, or the slot-4
  // bundle) must seed _isCursorAllert before the run's first Map_loadMap.
  wireRoP3CashCursor(c.rop3.session, host.saves);
  rop3SeedNetSurveyAnswers(host);
  c.rop3.session.world3CursorMoved = () => {
    if (c.state.world.nav) c.rop3PublishIdleNav(c.state.world.nav);
  };
  // S08-07: Map_SetEffShake @0x747b4 (not skipping) calls SM_Vibrator(500)
  // @0x747e0..@0x747e4; SM_Vibrator @0x8a8b8 reads the live SM_SetVibrator
  // gate @0x8a048 (option cell 9) and only then MC_mdaVibrator(100, 500)
  // @0x9421c -> AndroidService::vibration. Install the world3 endpoint
  // BEFORE the opening drains (rop3ResetWorldNav adds it again later).
  c.rop3.session.world3Hooks = {
    ...(c.rop3.session.world3Hooks ?? {}),
    /** @param {...any} args */
    vibrate: (...args) => c.rop3WorldVibrate(...args),
    /** @param {any} key */
    keyArm: (key) => c.state.session.sessionObj.hudKeyArm(key),
  };
  const runDriver = buildRop3RunDriver(c, sessionObj, host);
  c.state.session.runDriver = runDriver;
  c.requestRoP3QuickSave = (effect = {}) => c.state.session.host.saves.requestQuickSave({ ...effect });
  return { sessionObj, hostCtx, host, runDriver };
}
