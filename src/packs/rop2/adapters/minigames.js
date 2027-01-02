// @ts-check
/**
 * Pack-2 host minigame lane.
 *
 * Mounts op20 minigames through the pure family contract (`createMiniGame`),
 * gates input/clocks on the art load, steps the family state between paints,
 * resolves into the SUC/FAIL switch and aborts on chapter expiry. Extracted
 * from `src/packs/rop2/index.js` lines 2647-3174; every ARM `@ 0x...` provenance
 * comment and dataset key is preserved.
 */

import { getSwitchEvent } from '../../../platform/classic/state.js';
import {
  POPUP as ROP2_MG_POPUP,
  SLOT_ART as ROP2_MG_SLOT_ART,
  SUC_SWITCH as ROP2_MG_SUC_SWITCH,
  FAIL_SWITCH as ROP2_MG_FAIL_SWITCH,
  createMiniGame,
  disposeMiniGame,
  stepMiniGame,
} from '../application/minigames/index.js';
import {
  describeRoP2MinigameDraw,
  paintRoP2Minigame,
  validateRoP2MinigameArt,
} from '../presentation/render/minigame.js';
import { parseSpriteRecord } from '../presentation/render/sprite.js';
import {
  rop2MiniGameKeyPressed,
  rop2MiniGameKeyReleased,
  rop2SetTouchPoint,
} from '../presentation/ui/key-latch.js';
import { readRop2WallMs } from './state.js';

const ROP2_MINI_FALLBACK_POLICY = Object.freeze({ isEnabled: () => false, patchFired: () => {} });

/**
 * @param {any} c
 * @returns {any}
 */
function readRop2MiniPolicy(c) {
  return c.patchPolicy ?? ROP2_MINI_FALLBACK_POLICY;
}

/**
 * @param {any} c
 * @param {any} error
 * @returns {void}
 */
function failRop2MiniMount(c, error) {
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
function finishRop2MiniMount(c) {
  c.state.mini.mounting = false;
  c.rop2.miniMounting = false;
  c.rop2.miniLoadInputs = null;
  c.rop2.miniMountHideAt = null;
}

/**
 * @param {any} c
 * @returns {void}
 */
function clearRop2MiniActive(c) {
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
function publishRop2MiniState(c) {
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
function beginRop2MiniMount(c, pending) {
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
function installRop2MiniRecord(c, pending, slot, state, createCtx, art) {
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

/**
 * @param {any} c
 * @param {any} item
 * @param {{ guestPaused: boolean, useNumpad: boolean }} ctx
 * @returns {void}
 */
function drainRop2MiniInputItem(c, item, ctx) {
  if (!c.state.input.keyLatch) return;
  const d = c.canvas.dataset;
  if (item.kind === 'keydown') {
    // classes.dex lambda$queueKey$2 @ 0x3cec8..0x3ced4 checks !guestPaused && !activityPauseRequested
    if (ctx.guestPaused || c.rop2.appHidden) return;
    const mgKey = ctx.useNumpad ? item.codeNumpad : item.codeDigit;
    if (mgKey === null || mgKey === undefined) return;
    const ok = rop2MiniGameKeyPressed(c.state.input.keyLatch, mgKey);
    d.rop2SoftkeyTap = `key:${item.key}:minigame${ok ? '' : ':latch-busy'}`;
    return;
  }
  if (item.kind === 'keyup') {
    if (ctx.guestPaused || c.rop2.appHidden) return;
    rop2MiniGameKeyReleased(c.state.input.keyLatch, /** @type {any} */ ({ policy: readRop2MiniPolicy(c) }));
    d.rop2KeyRelease = 'minigame';
    return;
  }
  if (item.kind === 'tap') {
    // classes.dex lambda$queueTouch$3 @ 0x3cf18 checks !guestPaused
    if (ctx.guestPaused) return;
    const ok = rop2SetTouchPoint(c.state.input.keyLatch, item.x, item.y, /** @type {any} */ ({ policy: readRop2MiniPolicy(c) }));
    d.rop2SoftkeyTap = `${item.x},${item.y}:${ok ? 'minigame:touch-pending' : 'minigame:touch-dropped'}`;
  }
}

/**
 * The loading frame's tail still runs queued hide/input (pause lambda @ 0x3ce54
 * behind NativeBridge.frame). resumeGuestForActivity @ 0x3d224 only requestRender;
 * the queued show parks MainFrame_ShowNotify for the next onDrawFrame
 * (@ 0x3cfac resumeGuestOnGlThreadIfNeeded, then @ 0x3cfb2 frame).
 * @param {any} c
 * @param {any} pendingShow
 * @returns {void}
 */
function resumeRop2MiniGuest(c, pendingShow) {
  const activityPaused = Boolean(c.state.frame.appHidden || c.rop2?.appHidden);
  if (pendingShow && typeof pendingShow.exec === 'function' && !activityPaused) pendingShow.exec();
}

/**
 * @param {any} c
 * @param {any[]} items
 * @param {any} fallbackState
 * @returns {void}
 */
function drainRop2MiniInputs(c, items, fallbackState) {
  if (!items || items.length === 0) return;
  const fam = c.state.mini.active?.state?.family ?? fallbackState.family;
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
    } else {
      drainRop2MiniInputItem(c, item, { guestPaused, useNumpad });
    }
  }
  resumeRop2MiniGuest(c, pendingShow);
}

/**
 * @param {any} c
 * @param {any} state
 * @returns {void}
 */
function drainRop2MiniQueuedInputs(c, state) {
  const queued = Array.isArray(c.rop2.miniLoadInputs) ? c.rop2.miniLoadInputs.splice(0) : [];
  if (c.state.frame.busy) c.rop2.miniPendingDrain = () => drainRop2MiniInputs(c, queued, state);
  else drainRop2MiniInputs(c, queued, state);
}

/**
 * @param {any} rawRec
 * @param {any} c
 * @returns {any}
 */
function parseRop2MiniSpriteRecord(rawRec, c) {
  return parseSpriteRecord(Uint8Array.from(rawRec.payloadHex.match(/../g) ?? [], (h) => Number.parseInt(h, 16)), rawRec.name, { policy: readRop2MiniPolicy(c) });
}

/**
 * @param {number} slot
 * @param {any} pending
 * @returns {{ recordNames: Set<string>, extras: any }}
 */
function collectRop2MiniRecordNames(slot, pending) {
  const recordNames = new Set();
  if (ROP2_MG_SLOT_ART[slot]?.bg) recordNames.add(ROP2_MG_SLOT_ART[slot].bg);
  if (pending.bgRecord) recordNames.add(pending.bgRecord);
  const extras = ROP2_MG_SLOT_ART[slot]?.extras ?? {};
  for (const name of [extras.timerStrip, extras.gbm, extras.spriteAtlas]) if (name) recordNames.add(name);
  // [p2-F5] F3 HUNK A art: i/IMG_SPACE rides the bundle so the drawUI softkey
  // pair (GameFrame_drawUI @ 0x42be8/@ 0x42c14) paints; the painter skipped the
  // icons silently while the bank was absent (MiniGame_Render never fails the
  // frame without them — host-owned art, @ 0x44ce8).
  recordNames.add('i/IMG_SPACE');
  // MiniGame_DrawPopUp → EventMgr_drawDnArrow @ 0x39ec4 blits _cGUIImage children.
  recordNames.add('i/IMG_GUI');
  // GameFrame_drawTimer(1) @ 0x45108 via MiniGame_Render @ 0x6879c..0x687a8
  // paints the active chapter countdown over the minigame with i/IMG_TIMER.
  recordNames.add('i/IMG_TIMER');
  if (pending.imbRecord) recordNames.add(pending.imbRecord);
  if (pending.roomBackRecord) recordNames.add(pending.roomBackRecord);
  return { recordNames, extras };
}

/**
 * @param {any} c
 * @param {Set<string>} recordNames
 * @returns {Promise<any>}
 */
async function loadRop2MiniImageBanks(c, recordNames) {
  const manifest = c.rop2.pack2.manifest;
  const images = /** @type {any} */ ({});
  for (const name of recordNames) {
    if (name === 'i/IMG_TIMER' && c.state.art.timerArt) {
      images[name] = [c.state.art.timerArt];
      continue;
    }
    const record = manifest.recordByName.get(name);
    if (!record) throw new Error(`rop2 minigame art: missing manifest record ${name}`);
    const list = [];
    for (const id of record.imageIds ?? []) {
      const image = manifest.imageById.get(id);
      list.push(image ? await c.renderer.loadImage(image.src, image.format) : null);
    }
    images[name] = list;
    if (name === 'i/IMG_TIMER' && list[0] && !c.state.art.timerArt) c.state.art.timerArt = list[0];
  }
  return images;
}

/**
 * @param {any} c
 * @param {number} slot
 * @param {any} pending
 * @returns {Promise<any>}
 */
async function ensureRop2MiniArt(c, slot, pending) {
  await Promise.resolve(c.ensureRop2HostArt?.()).catch(() => null); // font (may stay null; the painter degrades to canvas text)
  const { recordNames, extras } = collectRop2MiniRecordNames(slot, pending);
  const images = await loadRop2MiniImageBanks(c, recordNames);
  const sprites = /** @type {any} */ ({});
  const spriteImages = /** @type {any} */ ({});
  if (extras.sprite && images[extras.spriteAtlas]) {
    const raw = (c.rop2.pack2.sprites?.raw?.sprites ?? []).find(/** @param {any} item */ (item) => item.name === extras.sprite && item.payloadHex);
    if (!raw) throw new Error(`rop2 minigame art: missing sprite payload ${extras.sprite}`);
    sprites[extras.sprite] = parseRop2MiniSpriteRecord(raw, c);
    spriteImages[extras.spriteAtlas] = images[extras.spriteAtlas];
  }
  return {
    images, banks: images, sprites, spriteImages,
    texts: c.rop2.content?.textBanks?.['t/T_MINI'] ? { 't/T_MINI': true } : {},
    font: c.state.art.hostArt?.font ?? null,
  };
}

/**
 * MiniGame_LoadRes @ 0x68810 loads all family resources before
 * MiniGame_Initialize (@ 0x689b8) and LoadFrame_Finalize (@ 0x5b6b8). The host
 * gates input dispatch, minigame frames and clocks until art is ready.
 * @param {any} c
 * @returns {Promise<void>}
 */
async function mountRop2Minigame(c) {
  if (c.state.mini.active || c.state.mini.mounting) return;
  const pending = c.rop2.session.pendingRequest;
  if (!pending || pending.type !== 'minigame') return;
  const mount = beginRop2MiniMount(c, pending);
  if (!mount) return;
  c.rop2PublishWaitState({ error: null, wait: 'minigame' });
  try {
    const art = await ensureRop2MiniArt(c, mount.slot, pending);
    if (c.rop2.session.pendingRequest !== pending) return;
    installRop2MiniRecord(c, pending, mount.slot, mount.state, mount.createCtx, art);
    drainRop2MiniQueuedInputs(c, mount.state);
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2MiniError = String(error?.message ?? error);
  } finally {
    finishRop2MiniMount(c);
  }
}

/**
 * MiniGame_SetPop @ 0x65bbc (0x65bf8) and ExitMiniGame @ 0x67ee8 (0x67f28):
 * GameFrame_TimerPause(1) (@ 0x430c0..@ 0x4311c) banks now-start and freezes.
 * @param {any} c
 * @param {any} input
 * @returns {void}
 */
function pauseRop2MiniChapter(c, input) {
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
function drainRop2MiniSfxCues(c) {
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
function finishRop2MiniStep(c, state, done) {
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
function rop2MiniStep(c, input) {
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
async function resolveRop2Minigame(c, s) {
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
function publishResolvedRop2MiniSwitch(c, slot, outcome) {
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
function abortRop2Minigame(c, via, { immediate = false } = {}) {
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

/**
 * [p2-F5] F3 HUNK A (host feed). MiniGame_Render play tail
 * at 0x68790..0x687a8: resume + tail-jump to GameFrame_drawTimer(1)
 * at 0x45108 — the chapter countdown rides the minigame canvas behind the
 * SAME guards paintRoP2RoomTimerHud uses (@ 0x45124 timer byte,
 * at 0x45140 image-loaded→timer2.loaded, @ 0x4514c limit≠0). Display words
 * are the LIVE _lcdG [+0x4c]/[+0x4e] (@ 0x6867c/0x686c8) = the logical
 * canvas size.
 * @param {any} c
 * @returns {any}
 */
function readRop2MiniRoomTimer(c) {
  try {
    const t = c.rop2.session?.game?.timer2 ?? null;
    const showY = c.state.world.nav?.view?.showY;
    // ME-3: the expiring drawTimer(1) drew zeros BEFORE TimerOff — the one-shot
    // rides this feed exactly once (room/mini paint XOR).
    const one = c.rop2.session?.takeTimerExpiryPaint?.() ?? null;
    if (one && Number.isFinite(one.remainMs) && Number.isFinite(showY)) {
      return { remainMs: one.remainMs, showY };
    }
    if (t && t.loaded === true && t.limitMs > 0 && Number.isFinite(showY)) {
      return { remainMs: t.limitMs - t.elapsedMs, showY };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Native GameFrame_drawUI @ 0x42ba0-0x42c90: settle any decrement owed by the
 * preceding GameFrame_Render (@ 0x45858->@ 0x4585c), read pre-decrement
 * _iSpaceFrm for this MiniGame_Render (@ 0x686f0), then @ 0x42c8c-@ 0x42c90
 * decrements counter once per rendered slice when lcdH > 300.
 * @param {any} c
 * @returns {number}
 */
function readRop2MiniSpaceFrame(c) {
  const mini = c.state.mini.active;
  const currentSlice = mini.slices ?? 0;
  let spaceFrm = mini.retainedSpaceFrm;
  if (spaceFrm === undefined || spaceFrm === null || mini.lastDrawnSlice !== currentSlice) {
    if (!(c.canvas.height <= 300)) c.rop2.settleSpaceFlash?.();
    spaceFrm = c.rop2.spaceFlashFrames?.() ?? 0;
    mini.retainedSpaceFrm = spaceFrm;
    mini.lastDrawnSlice = currentSlice;
    if (!(c.canvas.height <= 300)) c.rop2.stepSpaceFlash?.();
  }
  return spaceFrm;
}

/**
 * Resume a paused chapter for the minigame drawTimer and return the resume
 * anchor (0 when the timer was already running).
 * @param {any} c
 * @param {any} postT2
 * @param {number | undefined} headAt
 * @returns {number}
 */
function resumeRop2MiniChapterDrawClock(c, postT2, headAt) {
  if (!postT2.paused) return 0;
  c.rop2.session?.setWallClockNow?.(() => readRop2WallMs(c));
  try { c.rop2VmFn('pauseGameTimer').call(c.rop2.session, false); } finally {
    c.rop2.session?.setWallClockNow?.(null);
  }
  const resumeAt = c.rop2.session?.lastClockAnchors?.()?.chapterAt ?? 0;
  if (resumeAt > 0) {
    c.rop2.chapterClockSampleAt = resumeAt;
    c.rop2.session?.noteChapterMidFrameOffset?.(Math.max(0, Math.floor(resumeAt - /** @type {any} */ (headAt))));
  }
  return resumeAt;
}

/**
 * GameFrame_drawTimer 0x43094 and 0x45800: save BOTH reads before the eight
 * clips, then apply expiry after the clips. Returns the expiry sample delta.
 * @param {any} c
 * @param {number | undefined} headAt
 * @param {number} resumeAt
 * @returns {number}
 */
function sampleRop2MiniDrawClock(c, headAt, resumeAt) {
  const readAt = readRop2WallMs(c);
  const paintExtraMs = (typeof headAt === 'number' && headAt > 0)
    ? Math.max(0, Math.floor(readAt - (resumeAt || headAt)))
    : 0;
  const precharged = c.rop2.session?._roomTimerRenderPrechargedMs ?? 0;
  const unpolledMs = Math.max(0, paintExtraMs - precharged);
  c.rop2VmFn('advanceGameClock').call(c.rop2.session, 0, 1, null, { prePollMs: unpolledMs, deferPoll: true });
  return readRop2WallMs(c) - readAt;
}

/**
 * @param {any} c
 * @returns {{ onPreRoomTimer: () => number | null, onPostRoomTimer: () => void }}
 */
function makeRop2MiniRoomTimerHooks(c) {
  const box = /** @type {any} */ ({ expirySample: null });
  function onPreRoomTimer() {
    const mini = c.state.mini.active;
    if (!mini || mini.state.popup !== ROP2_MG_POPUP.PLAY || mini.state.done) return null;
    const postT2 = c.rop2.session?.game?.timer2;
    if (!(postT2 && postT2.loaded && postT2.limitMs > 0)) return null;
    const headAt = c.rop2.session?._frameHeadAt;
    const resumeAt = resumeRop2MiniChapterDrawClock(c, postT2, headAt);
    box.expirySample = sampleRop2MiniDrawClock(c, headAt, resumeAt);
    return postT2.limitMs - postT2.elapsedMs;
  }
  function onPostRoomTimer() {
    if (box.expirySample === null) return;
    // GameFrame_drawTimer's expiry compare uses the saved SECOND read
    // (@ 0x45800) against the entry readout (@ 0x43094): the delta is signed, so
    // a backward wall step between the reads keeps the chapter. Pass it
    // through verbatim — the positive-only clamp would expire prematurely.
    const expiryExtraMs = box.expirySample;
    box.expirySample = null;
    const verdict = c.rop2VmFn('pollTimer').call(c.rop2.session, 1, expiryExtraMs, { allowSignedExtra: true });
    // This drawTimer already painted its eight entry-sampled cells. Do not
    // hand the VM's pending expiry overlay to the next owner.
    if (verdict === 'expiry') c.rop2.session?.takeTimerExpiryPaint?.();
    if (c.rop2.session?.snapshot()?.wait !== 'minigame' || !c.rop2.session?.game?.timer2?.loaded) {
      if (c.state.mini.active) abortRop2Minigame(c, 'timerExpiry');
    }
  }
  return { onPreRoomTimer, onPostRoomTimer };
}

/**
 * @param {any} c
 * @param {any} miniRoomTimer
 * @param {number} spaceFrm
 * @param {any} hooks
 * @returns {any}
 */
function buildRop2MiniPlan(c, miniRoomTimer, spaceFrm, hooks) {
  const mini = c.state.mini.active;
  return (c.describeRoP2MinigameDraw ?? describeRoP2MinigameDraw)(mini.state, {
    ...mini.env,
    texts: mini.texts ?? undefined,
    lcdW: c.canvas.width,
    lcdH: c.canvas.height,
    roomTimer: miniRoomTimer,
    // MiniGame_Render @ 0x686f0 calls the SAME GameFrame_drawUI: the strip pair
    // rides the live shared _iSpaceFrm, not constant 255.
    spaceFrm: spaceFrm ?? 0,
    // ANA-01: the popup arrow blinks on the live MainFrame[0]
    // (EventMgr_drawDnArrow @ 0x39ec4), never a per-mount counter.
    gameFrameCount: c.rop2.session?.gameFrameCount ?? mini.state.frameCount,
    sampleNow: () => readRop2WallMs(c),
    onPreRoomTimer: hooks.onPreRoomTimer,
    onPostRoomTimer: hooks.onPostRoomTimer,
    renderFamily: mini.renderPending ? /** @param {any} draw */ (draw) => {
      const pending = mini.renderPending;
      mini.renderPending = null;
      rop2MiniStep(c, { ...pending, draw });
      return c.state.mini.active?.state ?? mini.state;
    } : null,
  });
}

/**
 * @param {any} c
 * @returns {void}
 */
function paintRop2MiniFrame(c) {
  const d = c.canvas.dataset;
  const mini = c.state.mini.active;
  if (!mini) return;
  if (!mini.art) { d.rop2MiniArt = 'pending'; return; }
  try {
    const miniRoomTimer = readRop2MiniRoomTimer(c);
    const spaceFrm = readRop2MiniSpaceFrame(c);
    const plan = buildRop2MiniPlan(c, miniRoomTimer, spaceFrm, makeRop2MiniRoomTimerHooks(c));
    (c.validateRoP2MinigameArt ?? validateRoP2MinigameArt)(plan, mini.art);
    const audit = (c.paintRoP2Minigame ?? paintRoP2Minigame)(c.renderer.ctx, plan, mini.art);
    // The full audit rides the dataset UNTRUNCATED: the Timing audit's
    // `images` array alone overruns any small slice, and the QA reader
    // JSON.parses it to reach the timerStrip op's `remainingMs`.
    d.rop2MiniPaint = JSON.stringify(audit);
    d.rop2MiniArt = 'painted';
    mini.firstRenderDone = true;
    publishRop2MiniState(c);
    drainRop2MiniSfxCues(c);
    const pendingAbort = c.state.mini.active?.pendingAbort;
    if (pendingAbort) abortRop2Minigame(c, pendingAbort, { immediate: true });
  } catch (/** @type {any} */ error) {
    d.rop2MiniError = String(error?.message ?? error);
  }
}

/**
 * Install the minigame lane on the shared host context `c`.
 * @param {any} c
 * @returns {any}
 */
export function createRop2MinigamesHost(c) {
  const api = {
    mountRop2Minigame: () => mountRop2Minigame(c),
    publishRop2MiniState: () => publishRop2MiniState(c),
    ensureRop2MiniArt: /** @param {any} slot @param {any} pending */ (slot, pending) => ensureRop2MiniArt(c, slot, pending),
    rop2MiniStep: /** @param {any} input */ (input) => rop2MiniStep(c, input),
    resolveRop2Minigame: /** @param {any} s */ (s) => resolveRop2Minigame(c, s),
    abortRop2Minigame: /** @param {any} via @param {any} options */ (via, options) => abortRop2Minigame(c, via, options),
    paintRop2MiniFrame: () => paintRop2MiniFrame(c),
  };
  Object.assign(c, api);
  return api;
}

export { mountRop2Minigame, rop2MiniStep, resolveRop2Minigame, abortRop2Minigame, paintRop2MiniFrame };
