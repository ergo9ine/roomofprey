// @ts-check
/**
 * Pack-1 game-over and credits presentation owners: asset resolution, preflight, initialization, and ensure.
 */

import { createNativeGameOver } from '../../presentation/ui/native-game-over.js';
import { createNativeCredits } from '../../presentation/ui/native-credits.js';
import {
  PACK1_NATIVE_MAX_RANK_SECONDS,
  recordHappyEndClear,
} from '../../../../storage/profile.js';
import { getLinkedText } from '../../../../resources/linked-text.js';
import {
  rop1FirePatch,
  rop1PatchEnabled,
  rop1PolicyOf,
} from '../state.js';
import {
  laneSession,
  lanePackId,
  laneGateCurrent,
  laneNotify,
  laneWarn,
  laneChildItems,
  playtimeNow,
} from './shared-host.js';
import {
  terminalNoteSessionRef,
  destroyTerminalGo,
  destroyTerminalCredits,
} from './terminal-state.js';

/**
 * Resolve GO image groups for one kind (throws on missing art, zero writes).
 * @param {any} h
 * @param {any} kind
 * @returns {Promise<any>}
 */
export async function resolveGameOverAssets(h, kind) {
  const renderer = h.c.renderer;
  /** @type {(name: string) => Promise<any>} */
  const loadGroup = async (name) => {
    const items = laneChildItems(h, name);
    const out = await h.c.api?.loadMenuImagesBounded?.(items ?? [], /** @type {(item: any) => any} */ ((item) => renderer.loadImage(item.url, item.format)));
    if (!out || out.length === 0) throw new Error(`native gameover art unavailable: ${name}`);
    for (const img of out) {
      if (!img) throw new Error(`native gameover art unavailable: ${name}`);
    }
    return out;
  };
  if (kind === 2) {
    const [rem1, rem2] = await Promise.all([loadGroup('s/REM1'), loadGroup('s/REM2')]);
    return { rem1, rem2, rec0: null, rem0: null, 'rec1-rem1': rem1, 'rec1-rem2': rem2 };
  }
  const [rem0] = await Promise.all([loadGroup('s/REM0')]);
  const rec0entry = h.c.state.assets.sprites?.get('s/REC0') ?? null;
  if (!rec0entry || !rec0entry.parsed) throw new Error('native gameover art unavailable: s/REC0');
  return { rem0, rem1: null, rem2: null, rec0: rem0, 'rec1-rem1': null, 'rec1-rem2': null };
}

/**
 * Bank the happy-end playtime once per owner and write the local clear.
 * @param {any} h
 * @param {any} owner
 * @param {any} loaderProcess
 * @returns {any}
 */
function initializeGameOverOwner(h, owner, loaderProcess) {
  if (!loaderProcess || owner.loaderInitialized) return owner;
  owner.loaderInitialized = true;
  // GameOver_load 0x3e694 -> Network_AfterHappyEnd 0x573d8 runs in loader9
  // Process, never in GameOver_OnMsgOpen's reservation frame: 0x573dc reads
  // local rankings first, then 0x573e8 pauses/banks playtime before sorting.
  if (lanePackId(h) !== 1 || owner.kind !== 2) return owner;
  const timers = h.c.state.timers;
  let playtimeBanked = false;
  const bankHappyEndPlaytime = () => {
    if (playtimeBanked) return timers.playtimeMs;
    playtimeBanked = true;
    const wall = playtimeNow(h);
    if (!timers.retainedNativePlaytimePaused && typeof timers.lastPlaytimeTick === 'number' && timers.lastPlaytimeTick) {
      timers.playtimeMs += Math.max(0, wall - timers.lastPlaytimeTick);
    }
    timers.lastPlaytimeTick = wall;
    timers.retainedNativePlaytimePaused = true;
    return timers.playtimeMs;
  };
  if (!owner.happyEndClearRecorded) {
    owner.happyEndClearRecorded = true;
    const capEnabled = rop1PatchEnabled(h.c, 'ROP1-B239');
    if (capEnabled) {
      rop1FirePatch(h.c, 'ROP1-B239', 'terminal.ensureGameOverOwner.maxRankSeconds', {
        maxRankSeconds: PACK1_NATIVE_MAX_RANK_SECONDS,
      });
    }
    try {
      recordHappyEndClear(() => localStorage, timers.playtimeMs, {
        // Approved ROP1-B239 (S15-06): the APK's GameFrame_PlaytimeForRank 0x3c4c0 limit 359999000 is milliseconds but Network_SortMyRank 0x57180 passes seconds, so the clear record is never capped; the port caps it at 359999 s.
        maxRankSeconds: capEnabled ? PACK1_NATIVE_MAX_RANK_SECONDS : Number.MAX_SAFE_INTEGER,
        nativeRankSlots: true,
        nativeRankOwner: globalThis,
        samplePlaytimeMs: /** @type {any} */ (bankHappyEndPlaytime),
        policy: rop1PolicyOf(h.c),
      });
    } catch (error) {
      // S15-V01 (round 28): the APK happy-end rank write (Network_WriteMyRank 0x57238) ignores a failed write silently; keep #status unchanged (developer console only).
      laneWarn(h, `클리어 기록 저장 실패: ${/** @type {any} */ (error).message}`);
    } finally {
      bankHappyEndPlaytime();
    }
  } else {
    bankHappyEndPlaytime();
  }
  return owner;
}

/**
 * Publish one GO owner for the live pending kind and kick off its preflight.
 * @param {any} h
 * @param {any} identity
 * @returns {any}
 */
function createGameOverOwner(h, identity) {
  const { kind, loaderProcess, occurrence, sessionToken, mapId, liveSession, liveToken } = identity;
  const sprites = h.c.state.assets.sprites;
  /** @type {any} */
  let controller;
  try {
    controller = createNativeGameOver({
      kind,
      rec0MaxFrames: 36,
      // The sky sprites store the resolved REC1 draw frame + 1, so their
      // counters wrap using the loaded sequence rather than growing forever.
      rec1MaxFrames: lanePackId(h) === 1 && kind === 2
        ? (sprites?.get('s/REC1')?.parsed?.sequences?.[1]?.frameCount ?? null)
        : null,
      onComplete: () => {
        // Arm only: the deferred drain invokes the typed resolver exactly
        // once AFTER the current paint boundary is released, with the
        // owner still held. Never resolve inside the paint hold (the
        // runAction would queue and the owner would be nulled early,
        // restarting the GO on the next frame).
        const armed = h.c.state.terminal.terminalGo;
        if (armed === null || armed.controller !== controller) return;
        if (armed.completionArmed) return;
        if (laneSession(h) !== liveSession || !laneGateCurrent(h, liveToken)) return;
        let live;
        try { live = laneSession(h).snapshot(); } catch { /* expected: a halting VM snapshot cannot arm completion */ return; }
        if (live.wait !== 'gameover' || live.pendingRequest?.type !== 'gameover' || live.pendingRequest?.id !== kind) return;
        if (!armed.hasPainted) return; // requires a successful native last frame first
        armed.completionArmed = { kind, sessionRef: liveSession, token: liveToken, occurrence };
      },
    });
  } catch (error) {
    laneNotify(h, `게임 오버 연출을 시작할 수 없습니다: ${/** @type {any} */ (error).message}`);
    return null;
  }
  const owner = {
    controller, kind, sessionRef: liveSession, sessionToken,
    occurrenceBound: occurrence, mapId, token: liveToken,
    assets: null, ready: false, lastTick: 0, paintSerial: 0,
    hasPainted: false, completionArmed: null, failed: false,
    happyEndClearRecorded: false, retainedPlan: null, preflight: null,
  };
  // Owner identity is published BEFORE real preflight validation starts,
  // so the async check below never observes a stale self.
  h.c.state.terminal.terminalGo = owner;
  initializeGameOverOwner(h, owner, loaderProcess);
  owner.preflight = /** @type {any} */ (gameOverPreflight(h, owner, liveSession, liveToken));
  return owner;
}

/**
 * @param {any} h
 * @param {any} owner
 * @param {any} liveSession
 * @param {number} liveToken
 */
async function gameOverPreflight(h, owner, liveSession, liveToken) {
  try {
    const assets = await resolveGameOverAssets(h, owner.kind);
    if (h.c.state.terminal.terminalGo !== owner) return 'stale';
    if (laneSession(h) !== liveSession || !laneGateCurrent(h, liveToken)) return 'stale';
    // Validate sprite entries before any step/paint.
    const sprites = h.c.state.assets.sprites;
    if (owner.kind === 2) {
      const rec1 = sprites?.get('s/REC1');
      if (!rec1 || !rec1.parsed) throw new Error('native gameover art unavailable: s/REC1');
    } else {
      const rec0 = sprites?.get('s/REC0');
      if (!rec0 || !rec0.parsed) throw new Error('native gameover art unavailable: s/REC0');
    }
    owner.assets = assets;
    owner.ready = true;
    return 'ready';
  } catch (error) {
    if (h.c.state.terminal.terminalGo === owner) {
      owner.ready = false;
      laneNotify(h, `게임 오버 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    }
    return 'failed';
  }
}

/**
 * Ensure the single GO owner for the live pending gameover.
 * @param {any} h
 * @param {any} [options]
 * @returns {any}
 */
export function ensureGameOverOwner(h, options = {}) {
  const { loaderProcess = true } = options;
  const state = h.c.state;
  const session = state.session.session;
  const lastSnap = state.session.lastSnap;
  if (state.screen.screen !== 'game' || !session || state.session.halt || !lastSnap) return null;
  if (lastSnap.wait !== 'gameover') {
    if (state.terminal.terminalGo) destroyTerminalGo(h, 'wait-left-gameover');
    return null;
  }
  const pending = lastSnap.pendingRequest;
  if (!pending || pending.type !== 'gameover' || !Number.isInteger(pending.id) || pending.id < 0 || pending.id > 3) {
    if (state.terminal.terminalGo) destroyTerminalGo(h, 'bad-pending');
    return null;
  }
  terminalNoteSessionRef(h, session);
  if (state.terminal.terminalCredits) destroyTerminalCredits(h, 'gameover-takes-over');
  const kind = pending.id;
  if (state.terminal.terminalGo && state.terminal.terminalGo.sessionRef === session
    && state.terminal.terminalGo.kind === kind
    && state.terminal.terminalGo.mapId === (lastSnap.mapId ?? null)
    && state.terminal.terminalGo.occurrenceBound === state.terminal.terminalOccurrence) {
    return initializeGameOverOwner(h, state.terminal.terminalGo, loaderProcess);
  }
  destroyTerminalGo(h, 'replaced-occurrence');
  state.terminal.terminalOccurrence += 1;
  return createGameOverOwner(h, {
    kind,
    loaderProcess,
    occurrence: state.terminal.terminalOccurrence,
    sessionToken: state.terminal.terminalSessionToken,
    mapId: lastSnap.mapId ?? null,
    liveSession: session,
    liveToken: state.session.request,
  });
}

/**
 * Publish the credits owner and its completion/preflight closures.
 * @param {any} h
 * @param {any} identity
 * @returns {any}
 */
function createCreditsOwner(h, identity) {
  const { occurrence, sessionToken, mapId, liveSession, liveToken } = identity;
  /** @type {any} */
  let controller;
  try {
    controller = createNativeCredits({
      linked: h.c.state.assets.linkedText,
      onComplete: () => {
        // Arm only: the deferred drain calls the menu boundary exactly
        // once AFTER the painted fade commit, with the owner still held.
        const armed = h.c.state.terminal.terminalCredits;
        if (armed === null || armed.controller !== controller) return;
        if (armed.completionArmed) return;
        if (laneSession(h) !== liveSession || !laneGateCurrent(h, liveToken)) return;
        let live;
        try { live = laneSession(h).snapshot(); } catch { /* expected: a halting VM snapshot cannot arm completion */ return; }
        if (live.wait !== 'credits') return;
        if (!armed.hasPainted) return; // requires the visible counter10 fade first
        armed.completionArmed = { sessionRef: liveSession, token: liveToken, occurrence };
      },
      onBgmIntent: () => {
        // BGM7 through the existing track owner (no duplicate player).
        try { h.c.api?.ensureTrack?.('bgm:7', liveToken); } catch { /* expected: audio gestures may be blocked */ }
      },
    });
  } catch (error) {
    laneNotify(h, `엔딩 크레딧을 시작할 수 없습니다: ${/** @type {any} */ (error).message}`);
    return null;
  }
  const owner = {
    controller, sessionRef: liveSession, sessionToken,
    occurrenceBound: occurrence, mapId, token: liveToken,
    ready: false, lastTick: 0, paintSerial: 0,
    hasPainted: false, completionArmed: null, failed: false,
    retainedPlan: null, preflight: null,
  };
  // Owner identity is published BEFORE real preflight validation starts.
  h.c.state.terminal.terminalCredits = owner;
  owner.preflight = /** @type {any} */ (creditsPreflight(h, owner, liveSession, liveToken));
  return owner;
}

/**
 * @param {any} h
 * @param {any} owner
 * @param {any} liveSession
 * @param {number} liveToken
 */
async function creditsPreflight(h, owner, liveSession, liveToken) {
  try {
    if (!h.c.renderer?.font || typeof h.c.renderer.font.drawGlyph !== 'function') {
      throw new Error('recovered bitmap font required for credits text');
    }
    // Validate exact linked texts before any step/paint.
    const linked = h.c.state.assets.linkedText;
    const roll = getLinkedText(linked, 'credits', 0);
    const end = getLinkedText(linked, 'credits', 1);
    if (typeof roll !== 'string' || roll.length === 0) throw new Error('credits roll text missing');
    if (typeof end !== 'string' || end.length === 0) throw new Error('THE END text missing');
    // Native GameOver_StepLoad 0x3e250..0x3e260 prepares/plays BG07 before
    // Credits_Render. The browser clip prepares asynchronously: await the
    // frame load barrier before declaring credits ready to step/paint.
    const awaitLoad = h.c.api?.awaitNativeFrameLoad;
    const barrier = h.c.api?.nativeFrameLoadBarrier;
    const load = typeof awaitLoad === 'function'
      ? awaitLoad(liveSession, liveToken)
      : (typeof barrier === 'function' ? barrier(liveSession, liveToken) : null);
    if (load) await Promise.resolve(load).catch(() => undefined);
    if (h.c.state.terminal.terminalCredits !== owner) return 'stale';
    if (laneSession(h) !== liveSession || !laneGateCurrent(h, liveToken)) return 'stale';
    owner.ready = true;
    return 'ready';
  } catch (error) {
    if (h.c.state.terminal.terminalCredits === owner) {
      owner.ready = false;
      laneNotify(h, `엔딩 크레딧 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    }
    return 'failed';
  }
}

/**
 * Ensure the single credits owner for the live credits wait.
 * @param {any} h
 * @returns {any}
 */
export function ensureCreditsOwner(h) {
  const state = h.c.state;
  const session = state.session.session;
  const lastSnap = state.session.lastSnap;
  if (state.screen.screen !== 'game' || !session || state.session.halt || !lastSnap) return null;
  if (lastSnap.wait !== 'credits') {
    if (state.terminal.terminalCredits) destroyTerminalCredits(h, 'wait-left-credits');
    return null;
  }
  terminalNoteSessionRef(h, session);
  if (state.terminal.terminalGo) destroyTerminalGo(h, 'credits-takes-over');
  if (state.terminal.terminalCredits && state.terminal.terminalCredits.sessionRef === session
    && state.terminal.terminalCredits.mapId === (lastSnap.mapId ?? null)
    && state.terminal.terminalCredits.occurrenceBound === state.terminal.terminalOccurrence) {
    return state.terminal.terminalCredits;
  }
  destroyTerminalCredits(h, 'replaced-occurrence');
  state.terminal.terminalOccurrence += 1;
  if (!state.assets.linkedText) {
    laneNotify(h, '엔딩 크레딧 자료가 부족합니다: linked text missing');
    return null;
  }
  return createCreditsOwner(h, {
    occurrence: state.terminal.terminalOccurrence,
    sessionToken: state.terminal.terminalSessionToken,
    mapId: lastSnap.mapId ?? null,
    liveSession: session,
    liveToken: state.session.request,
  });
}
