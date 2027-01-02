// @ts-check
/**
 * Pack-2 host minigame lane — Minigame stepping, SFX cue drain, resolve/abort and switch publishing.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { getSwitchEvent } from '../../../../platform/classic/state.js';
import {
  POPUP as ROP2_MG_POPUP,
  SUC_SWITCH as ROP2_MG_SUC_SWITCH,
  FAIL_SWITCH as ROP2_MG_FAIL_SWITCH,
  disposeMiniGame,
  stepMiniGame,
} from '../../application/minigames/index.js';
import { readRop2WallMs } from '../state.js';
import { readRop2MiniPolicy, clearRop2MiniActive, publishRop2MiniState } from './mini-state.js';

/**
 * MiniGame_SetPop @ 0x65bbc (0x65bf8) and ExitMiniGame @ 0x67ee8 (0x67f28):
 * GameFrame_TimerPause(1) (@ 0x430c0..@ 0x4311c) banks now-start and freezes.
 * @param {any} c
 * @param {any} input
 * @returns {void}
 */
export function pauseRop2MiniChapter(c, input) {
  const t = c.rop2.session?.game?.timer2;
  if (!t || t.paused || t.limitMs <= 0) return;
  const mini = c.state.mini.active;
  const miniDeltaMs = mini?.lastSliceMs > 0 ? mini.lastSliceMs : 50;
  let unchargedMs = mini.chapterAccruedSlice ? 0 : miniDeltaMs;
  const pauseWallNow = readRop2WallMs(c);
  const headAt = c.rop2.session?._frameHeadAt;
  if (typeof headAt === 'number' && headAt > 0) {
    unchargedMs += Math.max(0, Math.floor(pauseWallNow - headAt));
  } else if (Number.isFinite(mini?.lastSliceMs) && input?.nowMs > mini?.clockMs) {
    unchargedMs += Math.floor(input.nowMs - mini.clockMs);
  }
  const midOff = c.rop2.session?._chapterMidFrameOffsetMs ?? 0;
  if (midOff > 0) unchargedMs = Math.max(0, unchargedMs - midOff);
  const precharged = c.rop2.session?._roomTimerRenderPrechargedMs ?? 0;
  if (precharged > 0) unchargedMs = Math.max(0, unchargedMs - precharged);
  try { c.rop2VmFn('accrueChapterTime').call(c.rop2.session, unchargedMs); } catch { /* expected: session not ready */ }
  try { c.rop2VmFn('pauseGameTimer').call(c.rop2.session, true); } catch { /* expected: session not ready */ }
  c.rop2.chapterClockSampleAt = 0;
}

/**
 * [P2-TC-01] drain the banked result-cue requests: one host request per
 * CHANGED SetPop(1|2) (MiniGame_SetPop @ 0x65bbc → SM_PlayEff(0,0)
 * at 0x7156c). The Timing settle frame banks TWO (createNum → SetPop(1)
 * at 0x65d18, then secs==0 drawTimer → SetPop(2) @ 0x660a0); the old mount
 * latch collapsed them into one. The dispatch plays every request
 * (PlayEffSound @ 0x714f8 → MC_mdaPlay @ 0x7a60c → clipPlaySoundEx
 * at 0x7dca0, no same-effect suppression), so issue each in order.
 * @param {any} c
 * @returns{void}
 */
export function drainRop2MiniSfxCues(c) {
  const mini = c.state.mini.active;
  if (!mini) return;
  const pendingCues = mini.state.sfxCount | 0;
  if (pendingCues <= 0) return;
  mini.state.sfxCount = 0;
  for (let i = 0; i < pendingCues; i += 1) {
    try { c.state.session.host.audio.handle({ type: 'minigame', phase: 'pop' }); } catch { /* expected: reducer */ }
  }
}

/**
 * @param {any} c
 * @param {any} state
 * @param {boolean} done
 * @returns {void}
 */
export function finishRop2MiniStep(c, state, done) {
  publishRop2MiniState(c);
  if (!done) return;
  // S13-R2-06: the result-dismissal frame is a played frame. KeyProc's
  // ExitMiniGame (@ 0x67ee8, via the @ 0x680e8..0x68100 / @ 0x68124 arms)
  // pauses only the chapter clock (TimerPause(1) @ 0x67f24) and never
  // GameFrame_PlaytimePause (@ 0x42f98), so the continuous _lPlayTime interval
  // includes this frame. resolveRoP2Minigame clears the active minigame
  // synchronously, which skips every per-frame playtime charge — bank the
  // frame's interval here, before the clear.
  const doneFrameMs = Number.isFinite(c.state.mini.active?.lastSliceMs) ? c.state.mini.active.lastSliceMs : 0;
  if (doneFrameMs > 0) {
    try { c.rop2VmFn('accruePlayTime').call(c.rop2.session, doneFrameMs); } catch { /* expected: session not ready */ }
  }
  void resolveRop2Minigame(c, state); // the module's OWN verdict; never an auto-success
}

/**
 * @param {any} c
 * @param {any} input
 * @returns {void}
 */
export function rop2MiniStep(c, input) {
  const mini = c.state.mini.active;
  if (!mini) return;
  // MiniGame_Render 0x686c4..0x687c0 paints the backdrop before the timed
  // family. Its state changes must run between actual draw calls. A host
  // without a paint owner completes the pure family step here.
  if (input?.type === 'tick' && typeof input.draw !== 'function'
    && (mini.state.family === 'Balance' || mini.state.family === 'Timing')) {
    mini.renderPending = input;
    return;
  }
  const popupBeforeStep = mini.state.popup;
  const stepped = (c.stepMiniGame ?? stepMiniGame)(mini.state, input, {
    draw: input?.draw,
    policy: readRop2MiniPolicy(c),
    sampleNow: () => {
      const wallNow = readRop2WallMs(c);
      const headAt = c.rop2.session?._frameHeadAt;
      // The ctx clock has its own origin; zero is a valid frame stamp.
      return typeof headAt === 'number'
        ? mini.clockMs + Math.floor(wallNow - headAt) : wallNow;
    },
    onPopup: () => pauseRop2MiniChapter(c, input),
    // MiniGame_SetPop @ 0x65c28..0x65c34 requests SM_PlayEff(0,0) @ 0x7156c
    // at the transition, before the family's later draws (Balance buttons
    // @ 0x674dc/0x6755c): play each banked request HERE and consume it so
    // the post-step/post-paint drains cannot replay it. Timing's settle
    // frame reaches two changed SetPops, hence two cues here.
    onSfx: /** @param {any} st */ (st) => {
      if ((st.sfxCount | 0) > 0) st.sfxCount -= 1;
      try { c.state.session.host.audio.handle({ type: 'minigame', phase: 'pop' }); } catch { /* expected: reducer */ }
    },
  });
  if (!c.state.mini.active) return;
  c.state.mini.active.state = stepped.state;
  const s = stepped.state;
  if ((popupBeforeStep === ROP2_MG_POPUP.PLAY && s.popup !== ROP2_MG_POPUP.PLAY) || s.done) {
    pauseRop2MiniChapter(c, input);
  }
  drainRop2MiniSfxCues(c);
  finishRop2MiniStep(c, s, stepped.done);
}

/**
 * @param {any} c
 * @param {any} s
 * @returns {Promise<void>}
 */
export async function resolveRop2Minigame(c, s) {
  const slot = c.state.mini.active?.slot;
  if (slot === undefined || slot === null) return;
  const outcome = s.success ? 'success' : 'failure';
  const d = c.canvas.dataset;
  d.rop2MiniDone = '1';
  disposeMiniGame(s);
  clearRop2MiniActive(c);
  // S13-R3-01: MiniGame_ExitMiniGame @ 0x67ee8 and LoadFrame_setLoadWhat(4)
  // never touch _mTimer; only GameFrame_SetElementFunc @ 0x43304 restores the
  // saved default.
  try {
    // S21-06: MiniGame_ExitMiniGame stages LoadFrame(4) for _curMapNum and
    // finalizes minigame resources; MiniGame_Render @ 0x68658 returns
    // immediately so the final framebuffer stays visible until the next
    // callback runs LoadFrame_Process @ 0x5b7dc.
    c.state.session.sessionObj.minigameResolve({ id: slot, outcome });
    publishResolvedRop2MiniSwitch(c, slot, outcome);
  } catch (/** @type {any} */ error) {
    d.rop2MiniOutcome = 'error';
    d.rop2MiniError = String(error?.message ?? error);
  }
}

/**
 * @param {any} c
 * @param {number} slot
 * @param {string} outcome
 * @returns {void}
 */
export function publishResolvedRop2MiniSwitch(c, slot, outcome) {
  const d = c.canvas.dataset;
  const g = c.rop2.session.game;
  const sucBit = ROP2_MG_SUC_SWITCH[slot];
  const failRaw = ROP2_MG_FAIL_SWITCH[slot];
  const successSet = getSwitchEvent(g, sucBit) === 1;
  const failSet = failRaw === 0xff ? null : getSwitchEvent(g, failRaw) === 1;
  d.rop2MiniOutcome = outcome;
  d.rop2MiniSwitch = successSet ? String(sucBit) : (failSet ? `fail:${failRaw}` : 'unset');
  d.rop2MiniSwitchSet = (successSet || failSet) ? '1' : '0';
  const snap = c.rop2.session.snapshot();
  c.rop2PublishWaitState(snap);
  d.rop2Map = String(snap.mapId);
  try { c.state.session.host.audio.handle({ type: 'minigame', phase: 'exit' }); } catch { /* expected: reducer */ }
  c.rop2Status(`검은방 2 — 미니게임 ${outcome} (스위치 ${successSet ? String(sucBit) : (failRaw === 0xff ? '없음' : String(failRaw))})`);
}

/**
 * ANA-03: the chapter-expiry abort — MiniGame_Render's drawTimer(1) tail
 * (@ 0x457d4 bit 44 := 1, TimerOff @ 0x43224, checkAndDoEvent(-1,13)
 * at 0x457f4) hands the element to EventMgr_OnMsgEvent @ 0x39b9c, which
 * replaces the minigame IMMEDIATELY through the shared MainFrame setter
 * (@ 0x5b980 — the same call MiniGame_SetElementFunc makes @ 0x67d88): no
 * verdict, no SUC/FAIL bit, no resolveMinigame, no origin re-entry. The VM
 * converted the wait and queued chunk 13 synchronously (minigameAbort effect);
 * the host only disposes the element and lets the converted wait run through
 * the normal slice tail. No audio: minigame enter/exit change nothing audibly
 * (audio.js MiniGame_Render @ 0x6864c).
 * @param {any} c
 * @param {string} via
 * @param {{ immediate?: boolean }} [options]
 * @returns {boolean}
 */
export function abortRop2Minigame(c, via, { immediate = false } = {}) {
  const mini = c.state.mini.active;
  if (!mini) return false;
  if (!immediate && via === 'timerExpiry') {
    mini.pendingAbort = via;
    return true;
  }
  try { disposeMiniGame(mini.state); } catch { /* expected: teardown never throws into the pump */ }
  clearRop2MiniActive(c);
  const d = c.canvas.dataset;
  d.rop2MiniOutcome = 'aborted';
  d.rop2MiniAbort = via;
  return true;
}
