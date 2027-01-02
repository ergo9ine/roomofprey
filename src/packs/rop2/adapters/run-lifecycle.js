// @ts-check
/**
 * Pack-2 host run lifecycle.
 *
 * Owns run start (new/continue/restart), the opening/landing settlement that
 * mirrors LoadFrame_Process -> MainFrame_Render, the terminal game-over and
 * credits mounts, the main-menu handoff and the op70/op24 menu-consume walk.
 * Extracted from `src/packs/rop2/index.js` lines 2304-2646 and 9513-9610;
 * every ARM `@ 0x...` provenance comment is preserved.
 */

import { installRoP2DefaultFrameRate } from '../domain/cadence.js';
import { applyRoP2Patch } from '../domain/patches/policy.js';
import { ROP2_SUBTITLE_PHASE } from '../presentation/render/title.js';
import { ROP2_SAVE_POPUP } from '../presentation/render/secondary.js';
import { importRoP2RunRecord } from './ui/saves.js';
import { readRop2WallMs } from './state.js';

/**
 * LoadFrame lw3 @ 0x5b79c runs GameData_LoadGame then MenuFrame_ReleaseRes
 * at 0x63a94: 0x63ab8/0x63ac4 SP_releaseSpResS the MAIN/M_SUB sprites, and
 * Gbm_ReleaseImage -> UM_knlFree @ 0x75f80..0x75f84 stores 0 to the image
 * pointer. The next title re-entry runs MenuFrame_LoadMenuRes @ 0x63b38
 * (only reloads a NULL image) -> SP_loadSpResS @ 0x72a34 -> SP_loadSprite
 * at 0x72440, whose 0x72a18-0x72a20 zeroes the frame byte (struct+0x40)
 * GameMenu_drawSubMenuTitle @ 0x46e88/@ 0x46eb0 uses. GameFrame_loadRes
 * at 0x44cfc -> GameMenu_LoadRes @ 0x4a17c resets the GM_T byte the same
 * way. So starting a run resets both phases to 0; ordinary menu open/close
 * and tab changes within one run keep them (S08-06).
 * @param {any} c
 * @returns {void}
 */
function resetRop2MenuResourcePhases(c) {
  ROP2_SUBTITLE_PHASE.cell = 0;
  c.state.menu.lastResolvedCell = null;
}

/**
 * @param {any} c
 * @param {any} entrySnap
 * @returns {void}
 */
function mountRop2EntryTerminal(c, entrySnap) {
  if (entrySnap.op21HandoffFrame) return;
  if (entrySnap.wait === 'gameover') ensureRoP2GameOverMount(c, { skipInitialClockCharge: true });
  else if (entrySnap.wait === 'credits') ensureRop2CreditsMount(c, { skipInitialClockCharge: true });
}

/**
 * @param {any} c
 * @param {any} entrySnap
 * @returns {void}
 */
function handleRop2EntryRetired(c, entrySnap) {
  const retiredOnRender = !entrySnap.error
    && entrySnap.wait === null
    && (entrySnap.queue?.length ?? 0) === 0
    && (c.rop2.session.funcQueue?.length ?? 0) === 0;
  if (retiredOnRender) {
    c.rop2.eventRetiredToIdleThisSlice = true;
    c.rop2.idleFirstRenderPending = true;
    c.state.world.firstDrawPending = true;
    c.state.world.eventReturnFrame = true;
    installRoP2DefaultFrameRate();
    try { c.state.session.host?.audio?.handle?.({ type: 'gameFrameSetElement' }); } catch { /* expected: reducer */ }
    c.rop2.noteGameFrameSetElement?.();
    c.rop2.noteEventReturnFrame?.();
  } else if (entrySnap.op21HandoffFrame === true) {
    c.rop2.advanceRoomTick?.();
  }
}

/**
 * S07-V02: timerCB @ 0x68c84 -> MainFrame_Render -> EventMgr_Render @ 0x3fb08 ->
 * EventMgr_tickEvent @ 0x3fb5c runs in the loader callback with 0 ms elapsed
 * since GameFrame_PlaytimeStart @ 0x43008. A pending loader renders as a no-op;
 * its Process @ 0x5b6f8 belongs to the next timerCB.
 * @param {any} c
 * @param {{ skipWhenTitleWait?: boolean, resumePlaytime?: boolean }} options
 * @returns {any}
 */
function settleRop2SceneEntry(c, { skipWhenTitleWait = false, resumePlaytime = false } = {}) {
  let entrySnap = c.rop2.session.snapshot();
  const entryHasEvent = entrySnap.wait !== null
    || (entrySnap.queue?.length ?? 0) > 0
    || (c.rop2.session.funcQueue?.length ?? 0) > 0;
  const entryLoaderPending = entrySnap.wait === 'loader';
  if (!entryLoaderPending && !entryHasEvent) {
    // S07-05: EventMgr_onMsgMapLoaded @ 0x3fe58..@ 0x3fe68 calls
    // GameFrame_SetElementFunc (@ 0x43304 -> MyTimer_setFrameRateDefault)
    // only when EventMgr_onMsgMapEvent returned 0 (no entry event).
    installRoP2DefaultFrameRate();
    return entrySnap;
  }
  if (entryLoaderPending) return entrySnap;
  if (skipWhenTitleWait && entrySnap.wait === 'title') return entrySnap;
  if (typeof c.rop2.session?.tick !== 'function') return entrySnap;
  // LoadFrame_setLoadWhat installs the loader element: MainFrame_Render
  // @ 0x5b824 jumps through the element pointer, so a pending loader runs
  // LoadFrame_Render (a no-op), never EventMgr_Render; its Process at
  // @ 0x5b6f8 belongs to the NEXT timerCB.
  //
  // S07-V02: timerCB @ 0x68c84 -> MainFrame_Render -> EventMgr_Render
  // @ 0x3fb08 -> EventMgr_tickEvent @ 0x3fb5c runs in the loader callback
  // with 0 ms elapsed since GameFrame_PlaytimeStart @ 0x43008.
  c.rop2VmFn('tick').call(c.rop2.session, 0, () => 0, { deferPoll: true });
  if (resumePlaytime && c.rop2.playtimePaused && !c.rop2.session.playTimePaused) {
    c.rop2.playtimePaused = false;
    c.rop2.resumeShowArmed = false;
    c.rop2.gameplayResumeAt = c.rop2.session._lastCallClockAnchors.playtimeAt || readRop2WallMs(c);
  }
  try { c.rop2.primeFrameArt?.(); } catch { /* expected: art bookkeeping */ }
  entrySnap = c.rop2.session.snapshot();
  c.rop2.noteDialogueArt?.(entrySnap);
  mountRop2EntryTerminal(c, entrySnap);
  handleRop2EntryRetired(c, entrySnap);
  return entrySnap;
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {{ digest?: boolean, status?: string | null }} [options]
 * @returns {void}
 */
function finishRop2SceneEntry(c, snap, { digest = false, status = null } = {}) {
  c.canvas.dataset.rop2Map = String(snap.mapId);
  c.state.frame.prevWait = snap.op21HandoffFrame === true ? '__op21_handoff__' : snap.wait;
  c.rop2ResetWorldNav();
  c.rop2PublishWaitState(snap);
  if (digest) c.canvas.dataset.rop2RunRestored = JSON.stringify(c.runDigest());
  c.state.input.softkeyStarted = true;
  if (c.startBtn) c.startBtn.hidden = true;
  if (c.INSPECT && typeof c.mountRoP2InspectHarness === 'function') c.mountRoP2InspectHarness();
  if (status) c.rop2Status(status);
}

/**
 * The opening PLAYS through the pump (never drains): enterScene runs
 * LoadFrame_Finalize @ 0x5b6d0 -> EventMgr_onMsgMapLoaded @ 0x3fe50
 * (Process-phase tickEvent @ 0x3f96c), and timerCB @ 0x68c84 immediately runs the
 * newly installed EventMgr_Render @ 0x3fb08 -> tickEvent @ 0x3fb5c in the SAME
 * callback (S07-V02).
 * @param {any} c
 * @returns {Promise<void>}
 */
async function beginRop2Opening(c) {
  c.state.input.softkeyStarted = true;
  try {
    c.rop2.eventRetiredToIdleThisSlice = false;
    c.rop2.enterScene(c.rop2.pack2.scenario.firstSceneId);
    c.state.session.gameStarted = true;
    await settleRop2SceneEntry(c, { skipWhenTitleWait: false, resumePlaytime: true });
    const snap = await Promise.resolve(c.rop2RepaintAfterTap?.());
    finishRop2SceneEntry(c, snap, { digest: false });
  } catch (error) {
    if (c.gate.isCurrent(c.token)) c.reportError(error, c.token);
  }
}

/**
 * S18-V01: GameFrame_loadTimer @ 0x431cc runs TimerOn (clock sample @ 0x4318c)
 * -> GM_LoadImage i/IMG_TIMER @ 0x431c0 -> TimerPause(1) for a positive saved
 * remaining. Reproduce that running interval around the real timer-image
 * install and bank it into the restored (paused) clock. Re-anchor frame and
 * playtime clocks on completion so the held loader/art interval does not
 * accrue to playtime (GameFrame_PlaytimeStart @ 0x43014/@ 0x43018).
 * @param {any} c
 * @param {any} decoded
 * @returns {Promise<number>}
 */
async function restoreRop2RunTimerArt(c, decoded) {
  const restoreRemaining = Number.isFinite(decoded?.run?.timerRemainingMs)
    ? Math.max(0, Math.trunc(decoded.run.timerRemainingMs)) : 0;
  if (!(restoreRemaining > 0)) return 0;
  // S18-V01: GameFrame_loadTimer @ 0x431cc runs TimerOn (clock sample
  // @ 0x4318c) -> GM_LoadImage i/IMG_TIMER @ 0x431c0 -> TimerPause(1)
  // (second sample @ 0x43104, bank @ 0x43108-0x4311c) for a positive saved
  // remaining. Reproduce that running interval around the real timer-image
  // install and bank it into the restored (paused) clock.
  const timerOnAt = readRop2WallMs(c);
  c.rop2.runLandingInFlight = true;
  try {
    if (typeof c.ensureRop2TimerArt === 'function') await c.ensureRop2TimerArt();
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2TimerArtError = String(error?.message ?? error);
  } finally {
    c.rop2.runLandingInFlight = false;
  }
  const timerLoadMs = Math.floor(readRop2WallMs(c) - timerOnAt);
  // S18-V01 / P2L6e-REV-02: GameData_LoadGame completes synchronously at
  // LoadFrame_Process @ 0x5b798; only afterwards does @ 0x5b7a0 call
  // GameFrame_PlaytimeStart. That function samples currentTime at
  // @ 0x43014 and stores the new playtime anchor at @ 0x43018. Re-anchor frame
  // and playtime clocks upon landing completion so the held loader/art-load
  // interval does not accrue to playtime.
  const loadDoneAt = readRop2WallMs(c);
  c.state.frame.lastSample = loadDoneAt;
  c.rop2.lastClockSampleAt = loadDoneAt;
  return timerLoadMs;
}

/**
 * @param {any} c
 * @returns {any}
 */
function resolveRop2LandingRepaint(c) {
  if (typeof c.rop2RepaintAfterTap === 'function') return c.rop2RepaintAfterTap();
  if (typeof c.rop2.repaintAfterTap === 'function') return c.rop2.repaintAfterTap();
  return c.rop2.session.snapshot();
}

/**
 * @param {any} c
 * @param {any} decoded
 * @param {{ full?: boolean }} [options]
 * @returns {Promise<void>}
 */
async function applyRop2RunLanding(c, decoded, options = {}) {
  const d = c.canvas.dataset;
  if (options.full === false) {
    // Restart: GameData_LoadGame(0) zeroed `_mapToLoad` (initForRestart
    // @ 0x420b4, again @ 0x426f8) and LoadFrame_Process @ 0x5b7d4 loads map 0 —
    // the stored map is never entered (T_MAINM[6] "게임을 처음부터 시작합니다").
    await beginRop2Opening(c);
    return;
  }
  const mapId = Number.isInteger(decoded?.run?.mapId) ? decoded.run.mapId : null;
  if (mapId === null) {
    d.rop2SaveError = 'rop2 host: installed run save carries no mapId';
    return;
  }
  try {
    const timerLoadMs = await restoreRop2RunTimerArt(c, decoded);
    importRoP2RunRecord(c.rop2.session, decoded, /** @type {any} */ ({ full: /** @type {any} */ (options).full !== false, timerLoadMs }));
    c.rop2.eventRetiredToIdleThisSlice = false;
    c.rop2.enterScene(mapId); // the loader-facade map handoff (GameData_LoadGame → enter)
    c.state.session.gameStarted = true;
    await settleRop2SceneEntry(c, { skipWhenTitleWait: true, resumePlaytime: false });
    // The entry chunk PLAYS through the pump (EventMgr_onMsgMapLoaded on the
    // lw3 Finalize): its dialogue/select/popup waits belong to the player.
    const snap = await resolveRop2LandingRepaint(c);
    finishRop2SceneEntry(c, snap, {
      digest: true,
      status: `검은방 2 — 저장된 장면 ${String(snap.mapId)}에서 이어합니다`,
    });
  } catch (/** @type {any} */ error) {
    d.rop2SaveError = String(error?.message ?? error);
    c.rop2Status(`검은방 2 — 이어하기 실패: ${String(error?.message ?? error)}`);
  }
}

/**
 * @param {any} c
 * @returns {boolean} false only on the ROP2-B19 refused-auto-save arm
 */
function startRop2NewRun(c) {
  // 처음부터: LoadForMainMenu + MX_sdRemove("at") + LoadGame(1) with
  // _iNewMenuState 0 (collection wipe) + the map-0 auto-save
  // (GameData_LoadGame @ 0x42698) — see saves.beginNewGame.
  const saved = c.state.session.host.saves.beginNewGame(c.rop2.session.profile);
  if (saved === false && c.patchPolicy
    && applyRoP2Patch(c.patchPolicy, 'ROP2-B19', 'GameData_LoadGame:newgame-autosave-failure', {})) {
    // ROP2-B19: a refused room-0 auto-save must not report false success by
    // silently starting play (the stored "ia" half survives in saves.js, so
    // the earned collection key is recoverable on the next title/shop load).
    // Refuse the start at this boundary and surface the failure on the
    // remounted title, mirroring the resume-failure arm below. Strict-
    // original keeps the native shape: the failure is ignored and play
    // begins. Stubs returning undefined keep the old proceed behaviour.
    c.state.session.gameStarted = false;
    c.canvas.dataset.rop2SaveError = 'rop2 host: new game auto-save failed';
    // On-canvas notice (ROP2-B19) + start-menu landing: mount() alone can
    // re-enter on a trapped confirm/delete-notice phase with no navigation.
    c.state.session.host.title.mount({ titleNotice: ROP2_SAVE_POPUP.failTexts.normal, resetToStart: true });
    c.rop2Status('검은방 2 — 새 게임 저장에 실패했습니다. 보유한 컬렉션 아이템은 그대로 남아 있습니다.');
    return false;
  }
  // S18-R4-11: LoadFrame_Process @ 0x5b6f8 calls PlaytimeStart @ 0x43008 AFTER
  // GameData_LoadGame and MenuFrame_ReleaseRes. Carry the intra-frame offset
  // into the first live clock charge so loading cost is excluded.
  // S18-R4-05: preserve the process-lifetime pause byte G+0x38.
  const startWallAt = readRop2WallMs(c);
  const inheritedPaused = Boolean(c.rop2.playtimePaused || c.rop2.session?.playTimePaused);
  c.rop2.playtimePaused = inheritedPaused;
  if (c.rop2.session) c.rop2.session.playTimePaused = inheritedPaused;
  c.rop2.gameplayResumeAt = 0;
  c.rop2.resumeShowArmed = false;
  c.rop2.lastClockSampleAt = startWallAt;
  c.rop2.selectClockSampleAt = 0;
  c.rop2.chapterClockSampleAt = startWallAt;
  if (!inheritedPaused && c.rop2.frameSampleAt > 0 && startWallAt > c.rop2.frameSampleAt) {
    c.rop2.session?.notePlaytimeMidFrameOffset?.(startWallAt - c.rop2.frameSampleAt);
  }
  c.state.session.gameStarted = true;
  c.preloadRoP2MenuArt?.();
  resetRop2MenuResourcePhases(c);
  return true;
}

/**
 * Continue_OnMsgOpen @ 0x74f4c / Restart_OnMsgOpen @ 0x74e60 ran
 * GameData_LoadForMainMenu before the confirm (the RAM the restart resets
 * filter). Continue: full restore; Restart: initForRestart carry-over only.
 * @param {any} c
 * @param {any} mode
 * @returns {boolean}
 */
function startRop2ResumeRun(c, mode) {
  const menuLoad = c.state.session.host.saves.loadForMainMenu();
  const menuReadFailed = Boolean(menuLoad && typeof menuLoad === 'object' && menuLoad.ok === false);
  const decoded = menuReadFailed
    ? null
    : c.state.session.host.saves.loadRun({ full: mode === 'continue', policy: c.patchPolicy });
  if (menuReadFailed || !decoded) {
    c.state.session.gameStarted = false;
    const isBaselineNoSave = !menuReadFailed && menuLoad === false;
    if (!isBaselineNoSave && c.patchPolicy
      && applyRoP2Patch(c.patchPolicy, 'ROP2-B19', 'GameData_LoadGame:resume-read-failure', {
        mode,
        reason: menuReadFailed ? (menuLoad.reason ?? 'storage-read-failed') : 'load-run-failed',
      })) {
      if (c.canvas?.dataset) {
        c.canvas.dataset.rop2SaveError = menuReadFailed
          ? `rop2 host: resume run load failed (${menuLoad.reason ?? 'storage-read-failed'})`
          : 'rop2 host: resume run load failed';
      }
      c.state.session.host.title.mount({ titleNotice: '불러오기 실패', resetToStart: true });
      c.rop2Status('검은방 2 — 저장 데이터를 불러오지 못했습니다.');
      return false;
    }
    c.state.session.host.title.mount();
    c.rop2Status('검은방 2 — 불러올 저장 데이터가 없습니다 (새 게임을 진행하세요).');
    return false;
  }
  const resumeWallAt = readRop2WallMs(c);
  c.rop2.playtimePaused = mode === 'continue';
  c.rop2.gameplayResumeAt = 0;
  c.rop2.resumeShowArmed = false;
  c.rop2.lastClockSampleAt = resumeWallAt;
  c.rop2.selectClockSampleAt = 0;
  c.rop2.chapterClockSampleAt = resumeWallAt;
  c.state.session.gameStarted = true;
  c.preloadRoP2MenuArt?.();
  resetRop2MenuResourcePhases(c);
  return true;
}

/**
 * @param {any} c
 * @param {any} mode
 * @returns {Promise<void>}
 */
async function startRop2Run(c, mode) {
  if (c.state.session.gameStarted || c.state.session.startInFlight) return;
  c.state.session.startInFlight = true;
  if (c.state.session.host) {
    c.state.session.host.pendingLoadWhat3 = null;
    c.state.session.host.pendingLoadWhat5 = false;
  }
  try {
    try { c.state.session.host.audio.handle({ type: 'title', phase: 'exit' }); } catch { /* expected: reducer */ }
    c.state.session.host.title.unmount();
    c.rop2ReleaseRunInterpreter();
    c.state.session.fx.lastMap = undefined;
    // LoadFrame load-what 5 @ 0x5b740 releases the game resources
    // (GameFrame_ReleaseRes @ 0x44c70 -> GameMenu_ReleaseRes); the load
    // (load-what 3 @ 0x5b7e0 -> GameMenu_LoadRes @ 0x4a17c -> SP_loadSprite
    // @ 0x72a18-0x72a20) zeroes the SPR_GM_T frame byte, so the next run's
    // inventory title starts at frame 0 (S08-06).
    c.state.menu.active.resetAnim?.();
    c.state.menu.lastResolvedCell = null;
    if (mode === 'new') {
      if (!startRop2NewRun(c)) return; // ROP2-B19 refused auto-save: title already remounted with the failure notice
      await beginRop2Opening(c);
      return;
    }
    startRop2ResumeRun(c, mode);
  } finally {
    c.state.session.startInFlight = false;
  }
}

/**
 * @param {any} c
 * @param {any} [options]
 * @returns {void}
 */
function ensureRoP2GameOverMount(c, options = {}) {
  const host = c.state.session.host;
  if (host.gameover.status().mounted) return;
  const id = c.state.session.sessionObj.gameoverId();
  if (!Number.isInteger(id)) return;
  c.canvas.dataset.rop2State = 'gameover';
  host.gameover.mount({ endingId: id, skipInitialClockCharge: c.state.frame.sessionTickedThisSlice, ...options });
}

/**
 * @param {any} c
 * @param {any} [options]
 * @returns {void}
 */
function ensureRop2CreditsMount(c, options = {}) {
  const host = c.state.session.host;
  if (host.credits.status().mounted) return;
  c.canvas.dataset.rop2State = 'credits';
  if (!host.credits.mount({ skipInitialClockCharge: c.state.frame.sessionTickedThisSlice, ...options })) {
    c.canvas.dataset.rop2Credits = 'unmountable'; // mount() already published the reason
  }
}

/**
 * @param {any} c
 * @param {any} endingId
 * @param {any} destination
 * @returns {Promise<void>}
 */
async function applyRop2GameOverLanding(c, endingId, destination) {
  const d = c.canvas.dataset;
  d.rop2GameOverApplied = destination?.kind === 'rewind'
    ? `rewind:map ${String(destination.mapToLoad)}`
    : String(destination?.kind ?? 'unknown');
  try {
    if (c.rop2.session.error) {
      throw new Error(`rop2 host seam MISSING: resolveGameOver halted (${c.rop2.session.error.message})`);
    }
    c.rop2.syncSceneFromVm(); // the rewind ran an ordinary map load (freeGameOver 0x43778)
    // The rewind's scene-15 entry chunk and a resumed script tail PLAY through
    // the pump (their dialogue is the player's to page) — never an
    // auto-answering drain. A tail that ends on op24 hands the frame to the
    // main menu (rop2ConsumeMenuHandoff, EventMgr_tickEvent @ 0x3fad0).
    if (rop2ConsumeMenuHandoff(c)) return;
    const snap = await Promise.resolve(c.rop2RepaintAfterTap?.());
    c.state.frame.prevWait = snap.wait;
    c.rop2ResetWorldNav(); // the rewind's map load re-inits the native cursor
    c.rop2PublishWaitState(snap);
    d.rop2Map = String(snap.mapId);
    c.rop2Status(`검은방 2 — 게임오버 후 장면 ${String(snap.mapId)}으로 돌아갑니다 (엔딩 ${String(endingId)})`);
  } catch (/** @type {any} */ error) {
    d.rop2GameOverError = String(error?.message ?? error);
    c.rop2Status(`검은방 2 — 게임오버 처리 실패: ${String(error?.message ?? error)}`);
  } finally {
    c.state.session.host.gameover.unmount();
  }
}

/**
 * ORIGINAL-BUG P2-S06-R4-01 support: the ONE global HF pen word
 * (HF_SetColor @ 0x52c50 stores it; HF_Initialize seeds 0xffffff). The native
 * quit path leaves the last menu pen; ROP2-B21 resets it at the boundary.
 * @param {any} c
 * @returns {void}
 */
function resetRop2ReturnPen(c) {
  const pen = c.state.session.hfPen;
  const policy = c.patchPolicy;
  if (pen.color !== '#ffffff' && policy
    && applyRoP2Patch(policy, 'ROP2-B21', 'GameMenu_QuitToMenu:reset-global-pen-boundary', { prevPen: pen.color })) {
    pen.color = '#ffffff';
  }
}

/**
 * The loadWhat-5 frame switch: a finished script whose op24 banked `[em+0x45a]`
 * (EventMgr_tickEvent @ 0x3fabc-0x3fad0 → LoadFrame lw5: GameFrame_ReleaseRes +
 * changeFreeRes, Finalize nextFrame 3 → MenuFrame_OnMsgOpen(1)) leaves the run
 * for the MAIN MENU.
 * @param {any} c
 * @returns {void}
 */
function rop2ReturnToMainMenu(c) {
  const d = c.canvas.dataset;
  const host = c.state.session.host;
  c.rop2.menuLoading = null;
  // S07-01: LoadFrame lw5 -> MenuFrame_OnMsgOpen(1) installs no MyTimer rate,
  // so the gameplay default persists on the returned title.
  if (c.state.menu.active?.isOpen?.()) c.state.menu.active.close();
  try { host.gameover.unmount(); } catch { /* expected: adapter best-effort */ }
  try { if (host.credits.status().mounted) host.credits.unmount(); } catch { /* expected: adapter best-effort */ }
  c.rop2ReleaseRunInterpreter();
  c.state.save.worldSaveStep = 0;
  c.state.save.collSaveStep = 0;
  c.rop2.collSaveBusy = false;
  c.rop2.collSavePopup = null;
  c.state.save.collSaveJustSaved = false;
  c.publishRoP2SavePopup?.({ closePopup: true });
  c.drainRop2Audio(); // the tail's op24 release (SM_ReleaseBgSnd @ 0x3efcc) lands BEFORE the menu music
  c.state.session.fx.lastMap = undefined; // the next Map_loadMap re-issues its scene BGM (Map_eventSceneInfo @ 0x5dec4)
  resetRop2ReturnPen(c);
  try { host.audio.handle({ type: 'title', phase: 'exit' }); } catch { /* expected: reducer */ }
  d.rop2MenuLoadWhat = '5';
  host.pendingLoadWhat3 = null;
  host.pendingLoadWhat5 = false;
  c.state.session.gameStarted = false;
  d.rop2State = 'title';
  host.title.mount();
  for (let guard = 0; guard < 3; guard += 1) {
    const phase = host.title.status().phase;
    if (phase !== 'confirm' && phase !== 'start' && phase !== 'resreq') break;
    host.title.dismiss();
  }
  // MenuFrame_OnMsgOpen @ 0x63bb8 replays BGM 0 on the menu it opens;
  // MenuFrame_Render @ 0x63e24 paints on the scheduled timerCB.
  if (host.title.status().phase === 'menu') {
    try { host.audio.handle({ type: 'menu', menu: 'main', phase: 'open' }); } catch { /* expected: reducer */ }
  }
  c.rop2Status('검은방 2 — 메인메뉴로 돌아갑니다.');
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function waitForRop2CollectionSaveAck(c) {
  // ORIGINAL-BUG P2-S17-R2-05 / P2-S21-19: EventMgr_tickEvent @ 0x3fabc-0x3fad0
  // installs LoadFrame_setLoadWhat(5) on the op24 tail without checking
  // _saveStep or waiting for QuikSave_KeyPressed @ 0x45a8c. ROP2-B19 restores
  // the acknowledgement wait.
  const policy = c.patchPolicy;
  return Boolean(policy && applyRoP2Patch(policy, 'ROP2-B19', 'EventMgr_tickEvent:wait-for-collection-save-ack', {
    justSaved: Boolean(c.state.save.collSaveJustSaved),
  }));
}

/**
 * @param {any} c
 * @returns {void}
 */
function releaseRop2CompletedCollectionSave(c) {
  // ORIGINAL-BUG P2-S21-19: the APK's op70 QuikSave(1) is bypassed by the op24 tail after two save renders — EventMgr_tickEvent @ 0x3fab4-0x3fad0 installs LoadFrame lw5 without consulting saveStep or waiting for a key ack (QuikSave_KeyPressed @ 0x45a8c keeps an otherwise implemented completed-save acknowledgement path the ending script never uses). Release the completed popup and let the pending loadWhat-5 handoff run.
  // ORIGINAL-BUG P2-S17-R2-05: EventMgr_tickEvent @ 0x3fabc-0x3fad0 installs LoadFrame_setLoadWhat(5) on the op24 tail without checking _saveStep or waiting for QuikSave_KeyPressed @ 0x45a8c, dismissing the op70 collection-save popup after one '콜렉션 저장완료' frame.
  c.state.save.collSaveStep = 0;
  c.rop2.collSaveBusy = false;
  c.publishRoP2SavePopup?.({ closePopup: true });
}

/**
 * Walk the VM effects the run emitted since the last slice, in order: an op70
 * `quicksavePrompt` opens the collection QuikSave(1); a `mapLoad` with
 * loadWhat 5 hands the run to the main menu. Returns true on a hand-off.
 * @param {any} c
 * @returns {boolean}
 */
function rop2ConsumeMenuHandoff(c) {
  const fx = c.rop2.session.effects;
  if (!Array.isArray(fx)) return false;
  if (c.state.save.collSaveStep === 0 && c.state.save.collSaveJustSaved === true) {
    // S17-R3-04 wrapper frame: the completion ProcessSave already ran and the
    // parked tap closed the popup, but the native QuikSave_Render wrapper
    // still paints this frame; rop2ReturnToMainMenu must take the following
    // loader callback (same one-frame hold as the no-ack path).
    c.state.save.collSaveJustSaved = false;
    return false;
  }
  if (fx.length < c.state.session.runFxSeen) c.state.session.runFxSeen = 0; // a load re-baselined the bank
  for (; c.state.session.runFxSeen < fx.length; c.state.session.runFxSeen += 1) {
    const e = fx[c.state.session.runFxSeen];
    if (!c.state.session.gameStarted) continue; // title-side effects never reach a run owner
    if (c.state.save.collSaveStep !== 0) {
      if (c.state.save.collSaveStep !== 1) return false; // pending/saving: the modal still owns the frame
      if (waitForRop2CollectionSaveAck(c)) return false;
      if (c.state.save.collSaveJustSaved) { c.state.save.collSaveJustSaved = false; return false; } // present the 완료 popup once
      releaseRop2CompletedCollectionSave(c);
    }
    if (e?.type === 'quicksavePrompt') {
      c.rop2CollectionQuikSaveOpen?.();
      c.state.session.runFxSeen += 1;
      return false;
    }
    if (e?.type === 'mapLoad' && e.loadWhat === 5) {
      c.state.session.runFxSeen += 1;
      rop2ReturnToMainMenu(c);
      return true;
    }
  }
  return false;
}

/**
 * Install the run-lifecycle lane on the shared host context `c`.
 * @param {any} c
 * @returns {any}
 */
export function createRop2RunLifecycleHost(c) {
  const api = {
    rop2ResetMenuResourcePhases: () => resetRop2MenuResourcePhases(c),
    startRop2Run: /** @param {any} mode */ (mode) => startRop2Run(c, mode),
    beginRop2Opening: () => beginRop2Opening(c),
    applyRop2RunLanding: /** @param {any} decoded @param {any} options */ (decoded, options) => applyRop2RunLanding(c, decoded, options),
    ensureRop2GameOverMount: /** @param {any} options */ (options) => ensureRoP2GameOverMount(c, options),
    ensureRop2CreditsMount: /** @param {any} options */ (options) => ensureRop2CreditsMount(c, options),
    applyRop2GameOverLanding: /** @param {any} endingId @param {any} destination */ (endingId, destination) => applyRop2GameOverLanding(c, endingId, destination),
    rop2ReturnToMainMenu: () => rop2ReturnToMainMenu(c),
    rop2ConsumeMenuHandoff: () => rop2ConsumeMenuHandoff(c),
  };
  Object.assign(c, api);
  return api;
}
