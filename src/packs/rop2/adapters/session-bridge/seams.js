// @ts-check
import { navigateToPackSelector } from '../../../../runtime/shell.js';
import { projectRoP2RunRecord } from '../ui/saves.js';
import { rop2TakeTouchPoint } from '../../presentation/ui/key-latch.js';
import {
  activateRop2TitleConfirm, clampRop2NegativeWallDelta, purchaseRop2TitleItem, readRop2WallMs,
} from '../state.js';
import { applyRop2TitlePhaseAudio } from './audio.js';
import { rop2VmFnOf, readRop2ClockAnchor, openRop2CollectionHub, publishRop2WaitState } from './shared.js';

/**
 * S18-R4-01: MiniGame_ExitMiniGame @ 0x67ee8 calls TimerPause(1) @ 0x67f28
 * exactly once, and GameFrame_TimerPause @ 0x430c0 returns without a clock read
 * when already paused (@ 0x430dc-@ 0x430e4). rop2MiniStep already banked the
 * exit frame and paused the chapter, so this adapter folds only a genuinely
 * running chapter — never re-banks a paused timer from a stale host anchor.
 * @param {any} c
 * @returns {void}
 */
export function foldRop2MinigameChapterClock(c) {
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
export function resolveRop2MinigameSeam(c, pack) {
  foldRop2MinigameChapterClock(c);
  return rop2VmFnOf(c, 'resolveMinigame').call(c.rop2.session, pack);
}

/**
 * Title actions: start-menu confirms, cash-shop ownership, save info and quit.
 * @param {any} c
 * @returns {any}
 */
export function createRop2TitleSeam(c) {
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
export function createRop2TitlePhaseSeam(c) {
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
export function createRop2SelectPopupSeam(c) {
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
export function createRop2GameoverCreditsSeam(c) {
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
export function createRop2SavesSeam(c) {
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
export function createRop2MinigameRouteSeam(c) {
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
