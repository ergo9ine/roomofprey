// @ts-check
import { installRoP2DefaultFrameRate } from '../../domain/cadence.js';
import { ROP2_TITLE_SUBMENU_PHASES } from './shared.js';

/**
 * @param {any} c
 * @param {number} mapId
 * @returns {number}
 */
export function sceneMusicByteOf(c, mapId) {
  const music = c.rop2.pack2.scenario?.byScene?.get(mapId)?.header?.music;
  return Number.isInteger(music) && music >= 0 && music <= 255 ? music : 255; // 255 = sxtb -1 = silent
}

/**
 * @param {any} c
 * @param {number} mapId
 * @param {boolean} finalLoad
 * @returns {void}
 */
export function selectRop2MapMusic(c, mapId, finalLoad) {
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
export function readRop2MapLoads(effects, seen) {
  if (!Array.isArray(effects)) return [];
  return effects.slice(seen).filter((e) => e.type === 'mapLoad' && Number.isInteger(e.targetMapId));
}

/**
 * @param {any} c
 * @param {any} e
 * @returns {void}
 */
export function drainRop2AudioEffectEvent(c, e) {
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
export function drainRop2AudioEffects(c) {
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
export function drainRop2Audio(c) {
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
export function applyRop2TitlePhaseAudio(c, phase, prev, opts) {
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
