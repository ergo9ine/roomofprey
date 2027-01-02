// @ts-check
/**
 * Pack-2 host save flows.
 *
 * The SysMenu two-phase save (`SysMenu_ProcessSave @ 0x46514`), the world
 * QuikSave(0) modal (`QuikSave_OnMsgOpen @ 0x45b08`), the collection
 * QuikSave(1) unlock write (`GameData_SaveEndSwitch @ 0x46560`) and the pack
 * profile persistence seam. Extracted from `src/packs/rop2/index.js` lines
 * 3397-3424 and 9169-9516; every ARM `@ 0x...` provenance comment and
 * `canvas.dataset.rop2*` key is preserved.
 */

import { installRoP2DefaultFrameRate } from '../domain/cadence.js';
import { applyRoP2Patch } from '../domain/patches/policy.js';
import { ROP2_SAVE_POPUP } from '../presentation/render/secondary.js';
import { rop2TakeTouchPoint } from '../presentation/ui/key-latch.js';
import { saveFlowGate, saveFlowSelect, saveFlowTick } from '../presentation/ui/secondary.js';
import { readRop2WallMs } from './state.js';

/**
 * Approved ROP2-B02: SysMenu_ProcessSave @ 0x46514 one rendered frame. The
 * native installs 저장완료 unconditionally after GameData_SaveGame @ 0x4659c;
 * the owner approved replacing only that word when the write returns false.
 * @param {any} c
 * @returns {any}
 */
function rop2MenuSaveCommitFrame(c) {
  const tick = c.state.menu.active.advanceSave(); // pending -> saving, or saving -> done + effect
  if (!tick.effect) return tick;
  const runOk = c.state.session.host.saves.saveRun();
  if (runOk) {
    c.canvas.dataset.rop2SaveBank = JSON.stringify(c.runDigest());
  } else if (shouldUseRop2SaveFailUi(c, 'ROP2-B02', 'SysMenu_ProcessSave:save-write-failure')) {
    c.rop2Status?.('검은방 2 — 런 저장 실패 (저장 불가 상태).');
    c.state.menu.active.markSaveFailed();
  }
  return tick;
}

/**
 * @param {any} c
 * @param {string} id
 * @param {string} site
 * @returns {boolean}
 */
function shouldUseRop2SaveFailUi(c, id, site) {
  const policy = c.patchPolicy;
  if (!policy) return true;
  return applyRoP2Patch(policy, id, site);
}

/**
 * @param {any} exported
 * @returns {any}
 */
function snapshotRoP2ProfileSave(exported) {
  const smsAgreeCount = ((exported?.smsAgreeCount ?? exported?.didAgreeSmsCnt ?? 0) | 0) & 0xff;
  return {
    options: Array.isArray(exported?.options) ? [...exported.options] : [],
    endings: Array.isArray(exported?.endings) ? [...exported.endings] : [],
    smsAgreeCount,
    didAgreeSmsCnt: smsAgreeCount,
  };
}

/**
 * Persist the RoP2 profile THROUGH the saves adapter (the pack's only
 * localStorage touchpoint): the native 12-byte "sob" record + the JSON
 * envelope, both under the PACK-2 namespace (RoP1 keys untouched).
 * @param {any} c
 * @returns {any} the exported profile, or false when a patched write refuses
 */
function persistRoP2Profile(c) {
  if (c.recoverRop2PendingProfile && !c.recoverRop2PendingProfile()) {
    if (shouldUseRop2SaveFailUi(c, 'ROP2-B19', 'OptMenu_saveFile:option-save-failure')) {
      delete c.canvas.dataset.rop2ProfileStored;
      c.canvas.dataset.rop2OptionSaveFailed = '1';
      c.rop2Status?.('검은방 2 — 옵션 저장 실패 (저장 불가 상태).');
    }
    return false;
  }
  const exported = c.rop2.session.exportProfile();
  const ok = c.state.session.host.saves.saveProfile(exported);
  // S08-R7-01 / ROP2-B19: a refused option write must not pose as saved.
  // Patched mode keeps the exact edit retryable (pendingProfileSave) and
  // tells the user; strict-original keeps the native unchecked close.
  if (ok === false && shouldUseRop2SaveFailUi(c, 'ROP2-B19', 'OptMenu_saveFile:option-save-failure')) {
    if (c.rop2) c.rop2.pendingProfileSave = snapshotRoP2ProfileSave(exported);
    delete c.canvas.dataset.rop2ProfileStored;
    c.canvas.dataset.rop2OptionSaveFailed = '1';
    c.rop2Status?.('검은방 2 — 옵션 저장 실패 (저장 불가 상태).');
    return false;
  }
  if (c.rop2) c.rop2.pendingProfileSave = null;
  delete c.canvas.dataset.rop2OptionSaveFailed;
  c.canvas.dataset.rop2ProfileStored = [...exported.endings].join(',');
  return exported;
}

/**
 * @param {any} c
 * @param {any} popup
 * @returns {void}
 */
function publishRoP2SavePopup(c, popup) {
  const d = c.canvas.dataset;
  if (!popup) return;
  if (popup.closePopup) { d.rop2WorldSave = 'idle'; return; }
  const sys = c.rop2.content?.textBanks?.['t/T_SYS']?.entries ?? [];
  // S17-R3-04: the native closed wrapper resolves Text_getText(-1,-1) to guest
  // 0x464c; carry that state explicitly so the raster keeps the banner and
  // draws no glyph.
  const nativeBlank = popup.nativeBlank === true;
  // Approved ROP2-B02: a failed write supplies its own failure word.
  const text = nativeBlank ? '' : readRop2SavePopupText(popup, sys);
  const record = /** @type {any} */ ({
    step: c.state.save.worldSaveStep,
    bank: popup.bank ?? 't/T_SYS',
    id: popup.id,
    text,
    dismiss: popup.dismiss === true,
  });
  if (nativeBlank) record.nativeBlank = true;
  d.rop2WorldSave = JSON.stringify(record);
}

/**
 * @param {any} popup
 * @param {any[]} sys
 * @returns {string | null}
 */
function readRop2SavePopupText(popup, sys) {
  if (typeof popup.text === 'string' && popup.text.length > 0) return popup.text;
  return sys[popup.id] ?? null;
}

/**
 * GameFrame_TimerPause @ 0x4310c-@ 0x4311c banks the signed ftime delta with no
 * clamp to zero.
 * @param {any} c
 * @param {number} rawMs
 * @returns {number}
 */
function clampRop2QuikSaveChapDelta(c, rawMs) {
  const floored = Math.floor(rawMs);
  if (!c.patchPolicy) return floored;
  return floored < 0 && applyRoP2Patch(c.patchPolicy, 'ROP2-B24', 'GameFrame_TimerPause:clamp-negative-chapter-delta', { rawDeltaMs: floored })
    ? 0 : floored;
}

/**
 * [p2-F1] p2c-world-quicksave-no-modal — the WORLD QuikSave(0) modal.
 * Native QuikSave_OnMsgOpen @ 0x45b08 sets the save state to pending(3) +
 * MenuFrame_setPopupMsg(0, 0x0e 저장중, 0x50) and NOTHING is written.
 * @param {any} c
 * @returns {string}
 */
function rop2WorldQuikSave(c) {
  if (c.state.save.worldSaveStep !== 0) return 'quicksave:busy'; // modal already up (gated)
  if (c.state.input.keyLatch) rop2TakeTouchPoint(c.state.input.keyLatch);
  c.state.save.worldSavePopupFrame = false;
  delete c.canvas.dataset.rop2WorldSaveRetained;
  pauseRop2ChapterForQuikSave(c);
  pauseRop2PlaytimeForQuikSave(c);
  const sel = saveFlowSelect(c.state.save.worldSaveStep, false); // idle -> pending + 저장중 popup
  c.state.save.worldSaveStep = sel.step;
  c.canvas.dataset.rop2Quicksave = 'pending';
  publishRoP2SavePopup(c, sel.popup);
  return 'quicksave:saving'; // 저장중 stands; the write is deferred to the pump
}

/**
 * GameFrame_KeyProc @ 0x44f68-@ 0x44f74 pauses chapter + playtime before
 * QuikSave_OnMsgOpen(0) @ 0x44f7c; each function samples its own clock.
 * @param {any} c
 * @returns {void}
 */
function pauseRop2ChapterForQuikSave(c) {
  const rop2 = c.rop2;
  try { rop2.session?.clearHostClockPrecharges?.(); } catch { /* expected: best effort */ }
  const t2 = rop2.session?.game?.timer2;
  const chapterRunning = Boolean(t2 && t2.loaded && t2.limitMs > 0 && !t2.paused);
  const chapStart = readRop2SaveClockAnchor(rop2);
  if (!chapterRunning) {
    try { c.rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* expected: best effort */ }
    return;
  }
  // ORIGINAL-BUG P2-S18-R4-04: TimerPause banks the signed ftime delta.
  const chapFracMs = chapStart > 0 ? clampRop2QuikSaveChapDelta(c, readRop2WallMs(c) - chapStart) : 0;
  if (chapFracMs !== 0) {
    try { c.rop2VmFn('accrueChapterTime').call(rop2.session, chapFracMs); } catch { /* expected: best effort */ }
  }
  try { c.rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* expected: best effort */ }
  rop2.chapterClockSampleAt = 0;
}

/**
 * @param {any} rop2
 * @returns {number}
 */
function readRop2SaveClockAnchor(rop2) {
  if (rop2.chapterClockSampleAt > 0) return rop2.chapterClockSampleAt;
  if (rop2.gameplayResumeAt > 0) return rop2.gameplayResumeAt;
  return rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0;
}

/**
 * @param {any} c
 * @returns {void}
 */
function pauseRop2PlaytimeForQuikSave(c) {
  const rop2 = c.rop2;
  const playRunning = !rop2.playtimePaused && !rop2.session?.playTimePaused && !rop2.session?.entrySettle;
  const playStart = rop2.gameplayResumeAt > 0
    ? rop2.gameplayResumeAt
    : (rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0);
  if (playRunning) {
    const playFracMs = playStart > 0 ? Math.max(0, Math.floor(readRop2WallMs(c) - playStart)) : 0;
    if (playFracMs > 0) {
      try { c.rop2VmFn('accruePlayTime').call(rop2.session, playFracMs); } catch { /* expected: best effort */ }
    }
  }
  try { c.rop2?.session?.pausePlayTime?.(true); } catch { /* expected: best effort */ }
  rop2.playtimePaused = true;
}

/**
 * SysMenu_ProcessSave @ 0x46514 frame step, driven once per room-idle
 * GameSlice: pending -> saving (nothing), saving -> done + the kind-0 at+ia
 * write + 저장완료 popup (dismiss).
 * @param {any} c
 * @returns {boolean}
 */
function rop2WorldSaveAdvance(c) {
  if (c.state.save.worldSavePopupFrame) {
    // The trigger-frame paint has finished: EventMgr owns the frame now.
    c.state.save.worldSavePopupFrame = false;
    if (c.state.save.worldSaveStep === 0) publishRoP2SavePopup(c, { closePopup: true });
  }
  recordRop2WorldSavePrevStep(c);
  delete c.canvas.dataset.rop2WorldSaveRetained;
  if (c.state.save.worldSaveStep === 0) return false;
  const out = saveFlowTick(c.state.save.worldSaveStep, false);
  c.state.save.worldSaveStep = out.step;
  if (out.effect === 'save') commitRop2WorldSaveWrite(c, out);
  publishRop2SaveTickResult(c, out);
  return pollRop2RoomTimerAfterSave(c);
}

/**
 * @param {any} c
 * @returns {void}
 */
function recordRop2WorldSavePrevStep(c) {
  if (c.rop2) c.rop2.worldSavePrevStep = c.state.save.worldSaveStep;
}

/**
 * @param {any} c
 * @param {any} out
 * @returns {void}
 */
function commitRop2WorldSaveWrite(c, out) {
  const runOk = c.state.session.host.saves.saveRun();
  c.canvas.dataset.rop2Quicksave = runOk ? 'saved' : 'refused';
  if (runOk) {
    c.canvas.dataset.rop2SaveBank = JSON.stringify(c.runDigest());
    return;
  }
  // Approved ROP2-B02: the native ProcessSave @ 0x46514 installs the 저장완료
  // word regardless of the write result; the owner approved showing the
  // failure word instead (success only after a real write).
  if (shouldUseRop2SaveFailUi(c, 'ROP2-B02', 'QuikSave_ProcessSave:save-write-failure')) {
    out.popup = { ...out.popup, text: ROP2_SAVE_POPUP.failTexts.normal };
  }
}

/**
 * @param {any} c
 * @param {any} out
 * @returns {void}
 */
function publishRop2SaveTickResult(c, out) {
  if (out.popup) {
    publishRoP2SavePopup(c, out.popup);
    return;
  }
  if (out.step === 0) {
    publishRoP2SavePopup(c, { closePopup: true });
    return;
  }
  retainRop2WorldSaveStepDataset(c);
}

/**
 * @param {any} c
 * @returns {void}
 */
function retainRop2WorldSaveStepDataset(c) {
  const raw = c.canvas.dataset.rop2WorldSave;
  if (!raw || raw === 'idle') return;
  try {
    const cur = JSON.parse(raw);
    if (cur && Number.isInteger(cur.id)) {
      c.canvas.dataset.rop2WorldSave = JSON.stringify({ ...cur, step: c.state.save.worldSaveStep });
    }
  } catch { /* expected: retain as is */ }
}

/**
 * S15-01: QuikSave_Render @ 0x465e4 runs SysMenu_ProcessSave @ 0x465f0 FIRST and
 * then renders the world underlay via GameFrame_Render @ 0x46674, whose
 * drawTimer -> EventMgr_checkAndDoEvent @ 0x3f938 can dispatch a room event and
 * cancel the later 2 -> 1 write.
 * @param {any} c
 * @returns {boolean}
 */
function pollRop2RoomTimerAfterSave(c) {
  const s = c.rop2?.session;
  if (!s || s.error || (s.gamePack?.id ?? 2) !== 2) return false;
  if (typeof s.pollRoomTimer !== 'function' || s.wait !== null) return false;
  if ((s.funcQueue?.length ?? 0) > 0 || (s.pendingMinigame ?? null) !== null) return false;
  let polled = false;
  c.rop2?.capturePreRenderDispatch?.('timer');
  try {
    polled = s.pollRoomTimer(null, 0, { allowPaused: true }) !== null;
  } catch { polled = false; }
  if (!polled) {
    c.rop2?.clearPreRenderDispatch?.();
    return false;
  }
  if (c.rop2 && Number.isFinite(s._lastTimerPollRemainMs)) c.rop2.heldTimerRemainMs = s._lastTimerPollRemainMs;
  if (didRop2SavePollDispatch(s)) handleRop2SavePollDispatch(c, s);
  else c.rop2?.clearPreRenderDispatch?.();
  return true;
}

/**
 * @param {any} s
 * @returns {boolean}
 */
function didRop2SavePollDispatch(s) {
  if (s._lastTimerPollDispatched === true) return true;
  if (s.wait !== null || (s.funcQueue?.length ?? 0) > 0) return true;
  return (s.pendingMinigame ?? null) !== null;
}

/**
 * QuikSave_Render @ 0x46614..@ 0x46650 still paints this frame's
 * world/timer/banner/message after the dispatch; only the later
 * SysMenu_ProcessSave ticks (and the 2 -> 1 write) are cancelled.
 * @param {any} c
 * @param {any} s
 * @returns {void}
 */
function handleRop2SavePollDispatch(c, s) {
  c.state.save.worldSaveStep = 0;
  c.state.save.worldSavePopupFrame = true;
  const idle = s.wait === null && (s.funcQueue?.length ?? 0) === 0 && (s.pendingMinigame ?? null) === null;
  if (idle) {
    c.state.world.firstDrawPending = true;
    installRoP2DefaultFrameRate();
    try { c.state.session.host.audio?.handle?.({ type: 'gameFrameSetElement' }); } catch { /* expected: reducer */ }
    try { c.rop2.noteGameFrameSetElement?.(); } catch { /* expected: badge */ }
  }
  try { c.rop2.primeFrameArt?.(); } catch { /* expected: art bookkeeping */ }
  try { c.rop2.noteDialogueArt?.(s.snapshot?.()); } catch { /* expected: art bookkeeping */ }
}

/**
 * QuikSave_KeyPressed @ 0x45a8c / QuikSave_checkTouchPoint @ 0x45a78 input gate:
 * while the modal stands every key/touch is swallowed; the 완료 (done) popup
 * also ACKS and hands back to the game. Returns true when consumed.
 * @param {any} c
 * @returns {boolean}
 */
function rop2WorldSaveModalInput(c) {
  if (c.state.save.collSaveStep !== 0) {
    if (c.state.save.collSaveStep === 1) ackRop2CollectionSave(c);
    return true;
  }
  const gate = saveFlowGate(c.state.save.worldSaveStep);
  if (!gate.swallow) return false;
  if (!gate.ack) return true;
  const out = saveFlowSelect(c.state.save.worldSaveStep, false); // done -> idle + closePopup
  c.state.save.worldSaveStep = out.step;
  publishRoP2SavePopup(c, { closePopup: true });
  c.canvas.dataset.rop2QuicksaveAck = '1';
  // QuikSave_KeyPressed @ 0x45ad8 returns the element to GameFrame;
  // GameFrame_SetElementFunc @ 0x432f4 -> MainFrame_initTouchPoint @ 0x5be94
  // clears the touch point (-1, -1).
  if (c.state.input.keyLatch) rop2TakeTouchPoint(c.state.input.keyLatch);
  installRoP2DefaultFrameRate();
  try { c.state.session.host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* expected: reducer */ }
  return true;
}

/**
 * ORIGINAL-BUG P2-S17-R3-04: a tap parked on the saving frame is consumed by
 * EventMgr_Render @ 0x3fcb8 in the completion render AFTER ProcessSave 2->1;
 * QuikSave_KeyPressed @ 0x45ae0 first calls EventMgr_OnMsgEvent, then
 * MenuFrame_keyPressPopupMsg(-5) @ 0x45acc clears _popMsg while the still
 * running QuikSave_Render wrapper (0x46648/0x46650) still paints.
 * @param {any} c
 * @returns {void}
 */
function ackRop2CollectionSave(c) {
  const justSaved = c.state.save.collSaveJustSaved === true;
  c.state.save.collSaveStep = 0;
  c.rop2.collSaveBusy = false;
  c.rop2.collSavePopup = null;
  const pol = c.patchPolicy;
  const cleanDismiss = justSaved && pol
    && applyRoP2Patch(pol, 'ROP2-B19', 'QuikSave_Render:keep-completion-caption-on-close');
  if (justSaved && !cleanDismiss) {
    // Text_getText @ 0x75c48 indexes the table with bank=-1 and reads guest
    // 0x464c; HF_DrawTextAnchorH2 draws the retained banner only.
    publishRoP2SavePopup(c, { bank: 't/T_SYS', id: -1, width: 0x50, dismiss: false, text: '', nativeBlank: true });
    return;
  }
  c.state.save.collSaveJustSaved = false;
  publishRoP2SavePopup(c, { closePopup: true });
}

/**
 * The COLLECTION QuikSave(1) an op70 unlock opens: EventMgr_setSwitch
 * at 0x3a964-@ 0x3a97c = stopSkip + setSwitchEndOn + `mov r0,#1; b
 * QuikSave_OnMsgOpen` (msg 0x12 콜렉션 저장중 @ 0x45ba0).
 * @param {any} c
 * @returns {boolean}
 */
function rop2CollectionQuikSaveOpen(c) {
  if (c.state.save.collSaveStep !== 0) return false;
  c.state.save.collSaveJustSaved = false;
  if (c.state.input.keyLatch) rop2TakeTouchPoint(c.state.input.keyLatch);
  const sel = saveFlowSelect(0, true); // idle -> pending + 0x12 popup
  c.state.save.collSaveStep = sel.step;
  c.rop2.collSaveBusy = c.state.save.collSaveStep !== 0;
  // S17-R3-03: stage the message without publishing it, so the op70 frame
  // keeps the ordinary EventMgr background and the saving popup first appears
  // one scheduled frame later.
  c.rop2.collSavePopup = sel.popup;
  c.canvas.dataset.rop2CollectionSave = 'pending';
  c.canvas.dataset.rop2WorldSave = 'idle';
  return true;
}

/**
 * @param {any} c
 * @returns {void}
 */
function rop2CollectionSaveAdvance(c) {
  if (c.state.save.collSaveStep === 0) return;
  const prevStep = c.state.save.collSaveStep;
  if (c.rop2) c.rop2.collSavePrevStep = prevStep;
  const out = saveFlowTick(c.state.save.collSaveStep, true);
  c.state.save.collSaveStep = out.step;
  c.rop2.collSaveBusy = c.state.save.collSaveStep !== 0;
  publishRop2CollectionSaveStage(c, prevStep, out);
  if (out.effect === 'saveCollection') commitRop2CollectionSave(c, out);
  if (out.popup) publishRoP2SavePopup(c, out.popup);
}

/**
 * @param {any} c
 * @param {number} prevStep
 * @param {any} out
 * @returns {void}
 */
function publishRop2CollectionSaveStage(c, prevStep, out) {
  // S17-R3-03: the first QuikSave_Render after the op70 frame runs
  // ProcessSave @ 0x465f0 (3->2) and only then paints the 저장중 message.
  if (!c.rop2.collSavePopup || prevStep !== 3 || out.step !== 2) return;
  publishRoP2SavePopup(c, c.rop2.collSavePopup);
  c.rop2.collSavePopup = null;
}

/**
 * @param {any} c
 * @param {any} out
 * @returns {void}
 */
function commitRop2CollectionSave(c, out) {
  if (c.recoverRop2PendingProfile && !c.recoverRop2PendingProfile()) {
    c.canvas.dataset.rop2CollectionSave = 'refused';
    if (shouldUseRop2SaveFailUi(c, 'ROP2-B02', 'QuikSave_SaveEndSwitch:save-write-failure')) {
      out.popup = { ...out.popup, text: ROP2_SAVE_POPUP.failTexts.collection };
    }
    c.state.save.collSaveJustSaved = true;
    return;
  }
  const ok = c.state.session.host.saves.flushCollectionSave();
  if (!ok && c.state.session.host.saves.handlesCollectionFailure !== true) persistRoP2Profile(c);
  c.canvas.dataset.rop2CollectionSave = ok ? 'saved' : 'refused';
  // Approved ROP2-B02: same failure notice in the native 콜렉션 저장완료 popup
  // slot when SaveEndSwitch @ 0x414d4 returned false.
  if (!ok && shouldUseRop2SaveFailUi(c, 'ROP2-B02', 'QuikSave_SaveEndSwitch:save-write-failure')) {
    out.popup = { ...out.popup, text: ROP2_SAVE_POPUP.failTexts.collection };
  }
  c.state.save.collSaveJustSaved = true;
}

/**
 * Install the save-flows lane on the shared host context.
 * @param {any} c
 * @returns {any}
 */
export function createRop2SaveFlowsHost(c) {
  const api = {
    rop2MenuSaveCommitFrame: () => rop2MenuSaveCommitFrame(c),
    persistRoP2Profile: () => persistRoP2Profile(c),
    publishRoP2SavePopup: /** @param {any} popup */ (popup) => publishRoP2SavePopup(c, popup),
    rop2WorldQuikSave: () => rop2WorldQuikSave(c),
    rop2WorldSaveAdvance: () => rop2WorldSaveAdvance(c),
    rop2WorldSaveModalInput: () => rop2WorldSaveModalInput(c),
    rop2CollectionQuikSaveOpen: () => rop2CollectionQuikSaveOpen(c),
    rop2CollectionSaveAdvance: () => rop2CollectionSaveAdvance(c),
  };
  Object.assign(c, api);
  return api;
}

export { rop2MenuSaveCommitFrame, persistRoP2Profile, publishRoP2SavePopup };
export { rop2WorldQuikSave, rop2WorldSaveAdvance, rop2WorldSaveModalInput };
export { rop2CollectionQuikSaveOpen, rop2CollectionSaveAdvance };
