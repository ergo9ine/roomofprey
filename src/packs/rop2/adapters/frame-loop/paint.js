// @ts-check
import {
  isRoP2IdleRoomOwner, paintRoP2TimerHud, planTimerHud, rop2TimerReadout,
} from '../../presentation/render/room.js';
import { paintRoP2WorldSavePopup } from '../../presentation/render/world-save.js';
import { syncRop2ScenePaintRetry } from '../state.js';
import { paintRop2SceneRetryPopup } from './scene-retry.js';

/**
 * One scheduled owner paint (timerCB @ 0x68c84 -> MainFrame_Render @ 0x5b80c).
 * @param {any} c
 * @param {{ scheduled?: boolean }} [opts]
 * @returns {void}
 */
export function rop2PaintFrame(c, opts) {
  const scheduled = Boolean(opts && opts.scheduled);
  if (!c.gate.isCurrent(c.token)) return;
  if (paintRop2TerminalFrame(c)) return;
  if (paintRop2MiniOwnerFrame(c, scheduled)) return;
  if (!c.state.session.gameStarted) { paintRop2PreGameFrame(c, scheduled); return; }
  paintRop2StartedFrame(c);
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function paintRop2TerminalFrame(c) {
  const rop2Host = c.state.session.host;
  const goStatus = rop2Host.gameover.status();
  if (goStatus.mounted && goStatus.running) { rop2Host.gameover.paint(); return true; }
  const crStatus = rop2Host.credits.status();
  if (crStatus.mounted && crStatus.running) { rop2Host.credits.paint(); return true; }
  return false;
}

/**
 * @param {any} c
 * @param {boolean} scheduled
 * @returns {boolean}
 */
export function paintRop2MiniOwnerFrame(c, scheduled) {
  if (!c.state.mini.active) return false;
  c.rop2.miniMountInFlight = null;
  c.paintRop2MiniFrame();
  if (scheduled && c.state.mini.active && c.state.mini.active.art && !c.state.mini.active.artPending) {
    c.state.mini.active.firstRenderDone = true;
  }
  return true;
}

/**
 * P2-G02: publish a deferred S21-11 retire-tick 'idle' snapshot only
 * after the painted frame commits (HUD/cursor overlays drawn). A newer
 * non-idle wait supersedes the deferred snapshot and drops it.
 * @param {any} c
 * @returns {void}
 */
export function flushDeferredRetireIdlePublish(c) {
  const snap = c.state.frame.deferredRetireIdleSnap ?? null;
  if (!snap) return;
  c.state.frame.deferredRetireIdleSnap = null;
  // A newer owner supersedes the deferred idle (live wait/queue check
  // only — no snapshot() call, which paint paths must not perturb).
  const session = c.rop2?.session ?? null;
  if (session?.error) return;
  if (session && (session.wait !== null && session.wait !== undefined)) return;
  if (session && (session.funcQueue?.length ?? 0) > 0) return;
  if (typeof c.rop2PublishWaitState === 'function') c.rop2PublishWaitState(snap);
}

/**
 * The started-game owner paint dispatch.
 * @param {any} c
 * @returns {void}
 */
export function paintRop2StartedFrame(c) {
  const rop2 = c.rop2;
  if ((c.state.menu.active.isOpen() || rop2.menuLoading) && !rop2.paintingEnteredEventBeforeMenu) return;
  if (rop2.eventRetiredToIdleThisSlice === true) return;
  if (syncRop2ScenePaintRetry(c)) {
    paintRop2SceneRetryPopup(c);
    return;
  }
  if (c.state.world.renderOwnedEventPending) {
    if (!c.state.qm.active?.open) { if (typeof c.paintRop2RoomTimerHud === 'function') c.paintRop2RoomTimerHud(true); else paintRop2RoomTimerHud(c, true); }
    return;
  }
  if (rop2.session?.wait === 'loader' && rop2.session.pendingLoader?.reason === 'minigame-exit') return;
  if (rop2.session?.wait === 'minigame') { drainRop2MiniMountPaint(c); return; }
  if ((rop2.session?.pendingMinigame ?? null) != null && rop2.session?.skipping === true) return;
  if (rop2.session?.op21HandoffFrame === true) return;
  if (typeof c.paintRop2Overlays === 'function') c.paintRop2Overlays(); else paintRop2Overlays(c);
  flushDeferredRetireIdlePublish(c);
}

/**
 * Pre-game title / collection / OptMenu scheduled frame.
 * @param {any} c
 * @param {boolean} scheduled
 * @returns {void}
 */
export function paintRop2PreGameFrame(c, scheduled) {
  const rop2Host = c.state.session.host;
  if (rop2Host?.pendingLoadWhat3 || rop2Host?.pendingLoadWhat5) return;
  const overlay = c.state.menu.optOverlay;
  if (paintRop2PreGameOverlay(c, scheduled, overlay)) return;
  const hub = c.state.session.collectionHub;
  if (hub.status?.().mounted) { paintRop2PreGameHub(c, scheduled, hub); return; }
  const titlePhaseBeforePaint = rop2Host.title.status?.()?.phase;
  rop2Host.title.paint({ scheduled });
  if (scheduled && titlePhaseBeforePaint
    && !['menu', 'gameinfo', 'logo', 'title'].includes(titlePhaseBeforePaint)) {
    c.rop2PreGameTouchFrameHead({ renderTail: true });
  }
}

/**
 * @param {any} c
 * @param {boolean} scheduled
 * @param {any} overlay
 * @returns {boolean}
 */
export function paintRop2PreGameOverlay(c, scheduled, overlay) {
  const rop2Host = c.state.session.host;
  if (overlay?.activationFramePending || rop2Host.title.hasStagedInput?.()) {
    if (scheduled && overlay) overlay.activationFramePending = false;
    rop2Host.title.paint({ scheduled });
    return true;
  }
  if (!overlay) return false;
  if (overlay.ready) {
    try { c.paintRoP2TitleOptions({ scheduled }); } catch (/** @type {any} */ error) { c.canvas.dataset.rop2TitleError = String(error?.message ?? error); }
    if (scheduled) c.rop2PreGameTouchFrameHead({ renderTail: true });
  }
  return true;
}

/**
 * The Collection hub paints OVER the title canvas while mounted.
 * @param {any} c
 * @param {boolean} scheduled
 * @param {any} hub
 * @returns {void}
 */
export function paintRop2PreGameHub(c, scheduled, hub) {
  if (hub.status().artPending === true) return;
  c.state.session.host.title.paintMenuFrameBack();
  hub.paint({ scheduled });
  if (!scheduled) return;
  if (typeof c.rop2CollectionTouchRenderTail === 'function') c.rop2CollectionTouchRenderTail();
  else c.rop2PreGameTouchFrameHead({ renderTail: true });
}

/**
 * @param {any} c
 * @returns {void}
 */
export function drainRop2MiniMountPaint(c) {
  const rop2 = c.rop2;
  const inflight = rop2.miniMountInFlight;
  if (!inflight) return;
  rop2.miniMountInFlight = null;
  const done = Promise.resolve(inflight).then(() => {
    const mini = c.state.mini.active;
    if (mini && typeof c.paintRop2MiniFrame === 'function') {
      mini.loaderCounted = false;
      c.paintRop2MiniFrame();
      if (c.state.mini.active && c.state.mini.active.art && !c.state.mini.active.artPending) {
        c.state.mini.active.firstRenderDone = true;
      }
    }
  });
  try {
    c.state.frame.repaintChain = c.state.frame.repaintChain.then(() => done, () => done).catch(() => null);
  } catch { /* expected: isolated harness */ }
}

/**
 * [tick-fix] The started-game overlay pass (select popup, acquisition popup,
 * the room timer HUD, the world-save popup, the quick-menu panel).
 * @param {any} c
 * @returns {void}
 */
export function paintRop2Overlays(c) {
  const rop2Host = c.state.session.host;
  rop2Host.select.paint();
  rop2Host.acquisition.paint();
  if (!c.state.qm.active?.open) paintRop2RoomTimerHud(c);
  paintRop2WorldSavePopupHud(c);
  c.paintRop2QuickMenuPanel();
}

/**
 * @param {any} c
 * @returns {Promise<any>}
 */
export function ensureRop2TimerArt(c) {
  const art = c.state.art;
  if (art.timerArt) return Promise.resolve(art.timerArt);
  if (!art.timerArtPromise) {
    art.timerArtPromise = (async () => {
      const record = c.rop2.pack2.manifest.recordByName.get('i/IMG_TIMER');
      if (!record) throw new Error('rop2 timer HUD: missing manifest record i/IMG_TIMER');
      const image = c.rop2.pack2.manifest.imageById.get((record.imageIds || [])[0]);
      if (!image) throw new Error('rop2 timer HUD: i/IMG_TIMER has no image');
      art.timerArt = await c.renderer.loadImage(image.src, image.format);
      return art.timerArt;
    })().catch((error) => { art.timerArtPromise = null; throw error; });
  }
  return art.timerArtPromise;
}

/**
 * Read-only per-frame chapter-clock mirror for the native-canvas ending tests.
 * @param {any} c
 * @param {any} session
 * @returns {void}
 */
export function publishRop2TimerMirror(c, session) {
  try {
    const mirror = session?.game?.timer2;
    if (mirror && mirror.loaded === true && Number(mirror.limitMs) > 0) {
      const remain = Number(mirror.limitMs) - Number(mirror.elapsedMs ?? 0);
      c.canvas.dataset.rop2TimerRemainMs = Number.isFinite(remain)
        ? String(Math.max(0, Math.trunc(remain))) : '';
      c.canvas.dataset.rop2TimerLimitMs = String(mirror.limitMs);
      c.canvas.dataset.rop2TimerPaused = mirror.paused === true ? '1' : '0';
    } else {
      c.canvas.dataset.rop2TimerRemainMs = '';
      c.canvas.dataset.rop2TimerLimitMs = '';
      c.canvas.dataset.rop2TimerPaused = '';
    }
  } catch { /* expected: observation only */ }
}

/**
 * Room-canvas chapter countdown — the production caller of planTimerHud
 * (native: GameFrame_Render @ 0x4587c `mov r0,#0` + @ 0x45880 drawTimer).
 * @param {any} c
 * @param {boolean} [gameFrameOwnerOverride]
 * @returns {void}
 */
export function paintRop2RoomTimerHud(c, gameFrameOwnerOverride = false) {
  let session = null;
  try { session = c.rop2.session ?? null; } catch { session = null; }
  publishRop2TimerMirror(c, session);
  const quikSaveFrameHold = c.state.save.worldSavePopupFrame === true;
  const gate = readRop2TimerHudGate(c, session, gameFrameOwnerOverride, quikSaveFrameHold);
  if (!gate) return;
  if (!c.state.art.timerArt) {
    void ensureRop2TimerArt(c).catch((error) => {
      c.canvas.dataset.rop2TimerArtError = String(error?.message ?? error);
    });
    return;
  }
  const showY = c.state.world.nav?.view?.showY;
  if (!Number.isFinite(showY)) return;
  paintRop2TimerHudOps(c, { session, showY, ...gate });
}

/**
 * Native guards for the room timer HUD (G+0x44 image-loaded @ 0x45140 maps to
 * timer2.loaded; limit!=0 @ 0x4514c maps to limitMs>0).
 * @param {any} c
 * @param {any} session
 * @param {boolean} gameFrameOwnerOverride
 * @param {boolean} quikSaveFrameHold
 * @returns {{ timer: any, expiryRemain: number | null, heldRemain: number | null } | null}
 */
export function readRop2TimerHudGate(c, session, gameFrameOwnerOverride, quikSaveFrameHold) {
  const heldFrame = gameFrameOwnerOverride || quikSaveFrameHold;
  const expiryRemain = readRop2TimerExpiryPaint(c, session, heldFrame);
  const heldRemain = heldFrame && Number.isFinite(c.rop2?.heldTimerRemainMs) ? c.rop2.heldTimerRemainMs : null;
  let timer = null;
  try { timer = session?.game?.timer2 ?? null; } catch { timer = null; }
  if (expiryRemain === null && !(heldRemain !== null && !isRop2Timer2Running(timer))) {
    if (!isRop2Timer2Running(timer)) return null;
    // ME-1: EventMgr_Render @ 0x3fb08 paints no chapter digits on event waits.
    if (!gameFrameOwnerOverride && !quikSaveFrameHold && !isRoP2IdleRoomOwner(session)) return null;
  }
  return { timer, expiryRemain, heldRemain };
}

/**
 * @param {any} timer
 * @returns {boolean}
 */
export function isRop2Timer2Running(timer) {
  return Boolean(timer && timer.loaded === true && timer.limitMs > 0);
}

/**
 * ME-3: the expiring poll's entry-sampled remain paints 00:00:00 once —
 * native draws the digits BEFORE the @ 0x457c0 expiry tail.
 * @param {any} c
 * @param {any} session
 * @param {boolean} heldFrame
 * @returns {number | null}
 */
export function readRop2TimerExpiryPaint(c, session, heldFrame) {
  let expiryRemain = null;
  try {
    const one = session?.takeTimerExpiryPaint?.() ?? null;
    if (one && Number.isFinite(one.remainMs)) expiryRemain = one.remainMs;
  } catch { expiryRemain = null; }
  if (expiryRemain !== null && heldFrame && c.rop2) c.rop2.heldTimerRemainMs = expiryRemain;
  return expiryRemain;
}

/**
 * @param {any} c
 * @param {{ session: any, showY: number, timer: any, expiryRemain: number | null, heldRemain: number | null }} plan
 * @returns {void}
 */
export function paintRop2TimerHudOps(c, plan) {
  const { session, showY, timer, expiryRemain, heldRemain } = plan;
  try {
    const sampledRemain = expiryRemain === null && heldRemain === null
      ? (session?.roomTimerPaintRemainMs?.() ?? null)
      : null;
    const remainMs = pickRop2TimerRemainMs(expiryRemain, heldRemain, sampledRemain, timer);
    const ops = planTimerHud({ readout: rop2TimerReadout(remainMs), showY, lcdW: c.canvas.width });
    const audit = paintRoP2TimerHud(c.renderer.ctx, ops, c.state.art.timerArt);
    c.canvas.dataset.rop2TimerHud = String(audit.painted);
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2TimerHudError = String(error?.message ?? error);
  }
}

/**
 * @param {number | null} expiryRemain
 * @param {number | null} heldRemain
 * @param {number | null} sampledRemain
 * @param {any} timer
 * @returns {number}
 */
export function pickRop2TimerRemainMs(expiryRemain, heldRemain, sampledRemain, timer) {
  if (expiryRemain !== null) return expiryRemain;
  if (heldRemain !== null) return heldRemain;
  if (Number.isFinite(sampledRemain)) return /** @type {any} */ (sampledRemain);
  return timer.limitMs - timer.elapsedMs;
}

/**
 * [p2-F5] F1 deferred-2 — the WORLD QuikSave RASTER popup over the room.
 * @param {any} c
 * @returns {void}
 */
export function paintRop2WorldSavePopupHud(c) {
  let raw = c.canvas.dataset.rop2WorldSave;
  if (!raw || raw === 'idle') raw = c.canvas.dataset.rop2WorldSaveRetained;
  if (!raw || raw === 'idle') return;
  let info = null;
  try { info = JSON.parse(raw); } catch { return; }
  if (!info || !Number.isInteger(info.id)) return;
  const nativeBlank = info.nativeBlank === true;
  const text = typeof info.text === 'string' ? info.text : null;
  if (!nativeBlank && !text) return;
  try {
    const painted = paintRoP2WorldSavePopup(c.renderer.ctx, /** @type {any} */ ({ text: text ?? '', id: info.id, blankText: nativeBlank }), { font: c.state.art.hostArt?.font ?? null });
    c.canvas.dataset.rop2WorldSavePaint = JSON.stringify({ geom: painted.geom, id: info.id });
    if (c.state.session.hfPen) {
      // ORIGINAL-BUG P2-S21-R4-06: QuikSave_Render @ 0x4664c supplies
      // 0x00ffffff to MenuFrame_drawPopupOnlyMsg @ 0x62f58.
      c.state.session.hfPen.color = '#ffffff';
    }
  } catch (/** @type {any} */ error) {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  }
}
