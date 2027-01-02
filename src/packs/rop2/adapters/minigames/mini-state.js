// @ts-check
/**
 * Pack-2 host minigame lane — Mini mount state: fallback policy, mount begin/install/fail/finish and state publishing.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { createMiniGame } from '../../application/minigames/index.js';
import { readRop2WallMs } from '../state.js';

export const ROP2_MINI_FALLBACK_POLICY = Object.freeze({ isEnabled: () => false, patchFired: () => {} });

/**
 * @param {any} c
 * @returns {any}
 */
export function readRop2MiniPolicy(c) {
  return c.patchPolicy ?? ROP2_MINI_FALLBACK_POLICY;
}

/**
 * @param {any} c
 * @param {any} error
 * @returns {void}
 */
export function failRop2MiniMount(c, error) {
  c.state.mini.mounting = false;
  c.rop2.miniMounting = false;
  c.rop2.miniLoadInputs = null;
  c.rop2.miniMountHideAt = null;
  c.canvas.dataset.rop2MiniError = String(error?.message ?? error);
}

/**
 * @param {any} c
 * @returns {void}
 */
export function finishRop2MiniMount(c) {
  c.state.mini.mounting = false;
  c.rop2.miniMounting = false;
  c.rop2.miniLoadInputs = null;
  c.rop2.miniMountHideAt = null;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function clearRop2MiniActive(c) {
  c.state.mini.active = null;
  c.rop2.miniCtxWallAt = null;
  c.state.mini.mounting = false;
  c.rop2.miniMounting = false;
  c.rop2.miniLoadInputs = null;
  c.rop2.miniMountHideAt = null;
  c.rop2.miniMountInFlight = null;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function publishRop2MiniState(c) {
  const mini = c.state.mini.active;
  if (!mini) return;
  const s = mini.state;
  c.canvas.dataset.rop2MiniState = JSON.stringify({
    slot: s.slot, family: s.family, popup: s.popup, done: !!s.done, success: !!s.success,
    // Read-only answer mirror for the native-canvas harness (the persisted
    // Ana/Digi store generated once at setSwitchEvent(50); never an input).
    answer: Array.isArray(s.answer) ? s.answer.slice() : null,
    command: Array.isArray(s.command) ? s.command : null,
    pos: Number.isInteger(s.pos) ? s.pos : null,
    flags: Array.isArray(s.flags) ? s.flags : null,
    hp: Number.isInteger(s.hp) ? s.hp : null,
    rounds: Number.isInteger(s.rounds) ? s.rounds : null,
  });
}

/**
 * S18-12: TimerSet samples the clock twice (start 0x64d70, pause 0x64d18).
 * Both reads stay in the synthetic game-time domain; the second one includes
 * the real milliseconds spent building the ctx.
 * @param {any} c
 * @param {any} pending
 * @returns {{ slot: number, state: any, createCtx: any } | null}
 */
export function beginRop2MiniMount(c, pending) {
  const slot = pending.slot;
  c.state.mini.mounting = true;
  c.rop2.miniMounting = true;
  c.rop2.miniLoadInputs = [];
  c.rop2.miniMountHideAt = null;
  let state = null;
  let createCtx = null;
  try {
    const createWallAt = readRop2WallMs(c);
    createCtx = c.state.session.sessionObj.minigameCreateCtx(slot); // answer (1/3/5) + rng (4/6/8/9) or the contract throws BY DESIGN
    createCtx.pauseNowMs = createCtx.nowMs + Math.max(0, readRop2WallMs(c) - createWallAt);
    state = createMiniGame(slot, { ...createCtx, policy: readRop2MiniPolicy(c) });
    if (!(c.rop2.gameplayResumeAt > 0) && !(c.rop2.lastClockSampleAt > 0)) {
      c.rop2.lastClockSampleAt = createWallAt;
    }
  } catch (error) {
    failRop2MiniMount(c, error);
    return null;
  }
  if (state.popup !== 'play') {
    // MiniGame_LoadMiniGame @ 0x67cf4 calls GameFrame_TimerPause(1)
    try { c.rop2VmFn('pauseGameTimer').call(c.rop2.session, true); } catch { /* expected: session not ready */ }
  }
  return { slot, state, createCtx };
}

/**
 * @param {any} c
 * @param {any} pending
 * @param {number} slot
 * @param {any} state
 * @param {any} createCtx
 * @param {any} art
 * @returns {void}
 */
export function installRop2MiniRecord(c, pending, slot, state, createCtx, art) {
  c.state.mini.active = {
    slot, state, art, artPending: false,
    clockMs: Number.isFinite(createCtx?.nowMs) ? createCtx.nowMs : 0,
    env: { backImgIdx: pending.backImgIdx, mapBackImgIdx: pending.mapBackImgIdx },
    texts: c.rop2.content?.textBanks?.['t/T_MINI']?.entries ? { entries: c.rop2.content.textBanks['t/T_MINI'].entries } : null,
    slices: 0,
    firstRenderDone: false,
    lastDrawnSlice: null,
    retainedSpaceFrm: null,
    // S14-03: the loader callback's frame IS this minigame's first frame.
    // timerCB @ 0x68c60 runs MainFrame_Process @ 0x5bf9c (one count at
    // 0x5bfa4-0x5bfb4) and then MainFrame_Render @ 0x5b80c in the SAME
    // callback; LoadFrame_Process case 6 @ 0x5b760 (MiniGame_LoadRes
    // @ 0x68810) tail-calls LoadFrame_Finalize @ 0x5b628, whose key-5 arm
    // @ 0x5b674/@ 0x5b6b8 calls MiniGame_SetElementFunc @ 0x67d40 — the
    // setter @ 0x5b980 stores MiniGame_Render @ 0x68620 into slot 0x968,
    // which MainFrame_Render @ 0x5b820-0x5b824 reads at call time. So the
    // first MiniGame_Render sees the loader frame's own count (c+1); the
    // next timerCB sees c+2. The handoff slice already took that count,
    // so the first minigame slice reuses it (cleared in rop2GameSlice's
    // rop2Mini arm) and only the next callback counts again.
    loaderCounted: true,
  };
  const d = c.canvas.dataset;
  d.rop2MiniSlot = String(slot);
  d.rop2MiniFamily = String(state.family);
  d.rop2MiniOutcome = '';
  d.rop2MiniDone = '0';
  publishRop2MiniState(c);
  try { c.state.session.host.audio.handle({ type: 'minigame', phase: 'enter' }); } catch { /* expected: reducer */ }
  // S14-01 / S14-02: GameSurface.queueKey / queueTouch / pauseGuestForActivity
  // (classes.dex @ 0x3d1d4 / @ 0x3d1f8 / @ 0x3d1a4 -> queueEvent @ 0x3d1ee / @ 0x3d21c /
  // @ 0x3d1ca) wait behind synchronous NativeBridge.frame (@ 0x3cfb2) while
  // LoadFrame_Process (@ 0x5b760 -> MiniGame_LoadRes @ 0x68810 -> LoadFrame_Finalize
  // @ 0x5b6b8) installs MiniGame_SetElementFunc (@ 0x67d40) and draws the first INTRO
  // frame; queued inputs and the pause callback then run in FIFO order, with
  // GameFrame_HideNotify (@ 0x43158 -> PlaytimePause @ 0x42fd4) sampling live wall time
  // when the callback executes, and the resume runs last on the next draw.
  c.state.input.keyLatch.touch = null; // MiniGame_SetElementFunc @ 0x67d94 -> MainFrame_ElementPointXY @ 0x5bec8 -> MainFrame_initTouchPoint @ 0x5be94
}
