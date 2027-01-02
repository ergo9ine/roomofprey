// S21-01 / S21-03 minimap pre-emption host fixture.
//
// Drives the real minimap paint owner (paintNativeMinimap) and the real modal
// controller factory (createMinimapController) with the production lifecycle
// callbacks (onPauseTimer / onResumeTimer / onRestoreFrameRate) on top of the
// real VM session, the real NativeCursorInput and the real Cursor_doingOkKey
// dispatch (finishNativeCursorPaint). Only the pixel renderer is replaced: its
// render(sceneState) calls sceneState.map.nativeCursorPaint at the drawMap
// cursor stage (tests/helpers/legacy-canvas2d-renderer.js 0x4f71c -> Cursor_drawCursor 0x30a98)
// and returns 'painted'; renderMinimapOverlay returns 'painted'.
//
// Native ground truth (scratch/apk/assets/guest/libroomofprey1.arm32):
// - GameFrame_KeyProcess '*' branch 0x3da00..0x3da14: GameFrame_TimerPause(1)
//   then MiniMap_OnMsgMiniMap 0x56504; no GameFrame_PlaytimePause 0x3d6d8.
// - MiniMap_Render 0x56598 -> GMenuFrame_drawMap 0x3afe0 -> drawMap 0x4f71c
//   -> Cursor_drawCursor 0x30a98; the last OK-motion frame tail-calls
//   Cursor_doingOkKey 0x309e4 (0x30c08).
// - Cursor_doingOkKey 0x30a20 EventMgr_OnEventMsgOkKey 0x394e8 ->
//   EventMgr_OnMsgEvent 0x377f0 replaces the MiniMap callbacks; 0x30a44
//   GameFrame_TimerPause(1) and no playtime call.
// - EventMgr_tickEvent 0x39510: an empty function returns 0 through
//   EventMgr_tick 0x39380 -> EventMgr_endEvent(1) + GameFrame_SetElementFunc
//   0x3dbbc inside the same Render (0x39640..0x39660).
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { parse } from 'acorn';
import { makeS05Host } from './s05-input-host.js';
import { readRop1HostFile, settle } from './rop1-host-test-harness.js';
import { resolveSceneLayout } from '../../src/packs/rop1/application/player-actions.js';
import { describeCursor } from '../../src/packs/rop1/presentation/render/native-cursor.js';
import { setSwitchEvent } from '../../src/platform/classic/state.js';

const minimapHudSource = readRop1HostFile('src/packs/rop1/adapters/minimap-hud.js');
const minimapHudAst = parse(minimapHudSource, { ecmaVersion: 'latest', sourceType: 'module' });
const mapsJson = JSON.parse(fs.readFileSync(new URL('../../public/assets/maps.json', import.meta.url), 'utf8'));

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  if (node.type) visit(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(child => walk(child, visit));
    else if (value && typeof value === 'object') walk(value, visit);
  }
}

/**
 * Source of one property value of the production `minimapDeps(c)` object the
 * modular lane passes to `createMinimapController` in
 * `src/packs/rop1/adapters/minimap-hud.js`.
 * @param {string} name
 * @returns {string}
 */
export function minimapDepsSource(name) {
  const matches = [];
  walk(minimapHudAst, node => {
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'minimapDeps') matches.push(node);
  });
  assert.equal(matches.length, 1, 'exactly one production minimapDeps owner');
  const returns = [];
  walk(matches[0], node => {
    if (node.type === 'ReturnStatement' && node.argument?.type === 'ObjectExpression') returns.push(node.argument);
  });
  assert.equal(returns.length, 1, 'minimapDeps returns one options object');
  const property = returns[0].properties
    .find(node => (node.key?.name ?? node.key?.value) === name);
  assert.ok(property?.value, `minimapDeps has ${name}`);
  return minimapHudSource.slice(property.value.start, property.value.end);
}

/** Production onRestoreFrameRate body: reset the frame callback + cadence. */
function restoreFrameRate(c) {
  const live = c.session;
  if (!live || live.gamePack?.id !== 1) return;
  if (live.nativeCursorInput) live.nativeCursorInput.point = null;
  live.nativeCursorNeedsCheck = true;
  if (c.frameLoop?.nativeTimer) c.frameLoop.nativeTimer.period = c.gameTickMs;
}

/**
 * Real Pack-1 minimap host over a shipped map. The room cursor can be placed
 * on a hotspot; `eventBit` sets one map-memory event bit (map 5 bit 37 makes
 * zone event 3 select the empty function 8).
 * `frameLoop: true` also installs the production frameLoop (GameFrame_Process,
 * play-time accrual and the open-minimap render branch).
 * @param {{ mapId?: number, eventBit?: number | null, frameLoop?: boolean }} [options]
 * @returns {any}
 */
export function makeMinimapPreemptHost({ mapId = 5, eventBit = null, frameLoop = false } = {}) {
  const shipped = JSON.parse(JSON.stringify(mapsJson.maps.find(entry => entry.id === mapId)));
  const imageDimensions = Object.fromEntries(
    Array.from({ length: 120 }, (_, i) => [i, { w: 275, h: 206 }]),
  );
  const h = makeS05Host({ map: shipped, imageDimensions, hud: true, realTimer: true });
  const { c, session } = h;
  if (eventBit !== null) setSwitchEvent(session.game, eventBit, 1);

  let now = 1000;
  c.GAME_PACK = { id: 1 };
  c.request = 7;
  c.gate = { issue: () => c.request, current: () => c.request, isCurrent: token => token === c.request };
  c.gameTickMs = 55;
  c.playtimeMs = 0;
  c.lastPlaytimeTick = now;
  c.retainedNativePlaytimePaused = false;
  c.retainedNativePlaytimeAnchor = now;
  c.performance = { now: () => now };
  c.runtime.perfNow = () => now;
  c.runtime.dateNow = () => now;
  c.Date = { now: () => now };
  c.gameTouchClock = () => now;
  c.lastSnap = session.snapshot();
  c.lastGeometry = null;
  c.lastMapId = session.mapId;
  c.lastPlacedMapId = session.mapId;
  c.lastTick = now;
  c.lastMenuTick = 0;
  c.lastQuickRetry = 0;
  c.lastSplashTick = 0;
  c.gameFrame = 0;
  c.menuTickCount = 0;
  c.pageIndex = 0;
  c.revealShown = 0;
  c.pendingAppTimerResume = null;
  c.pendingRoomTimerResume = null;
  c.pendingCheckpointPlaytimeResume = null;
  c.pendingNativeTitleReturn = null;
  c.quickSaveState = null;
  c.quickSaveGen = 0;
  c.nativeFramePrepareAtStart = null;
  c.timerExpired = false;
  c.appHidden = false;
  c.paused = false;
  c.halt = null;
  c.mg = null;
  c.secondary = null;
  c.manifest = null;
  c.groupChildren = () => null;
  c.buildSceneState = (snap) => {
    const layout = resolveSceneLayout(session.mapsById.get(snap.mapId), snap);
    const cursor = describeCursor(snap, { layout, spriteDefs: c.sprites });
    return {
      map: { cursor, covered: snap.covered === true, mapEffect: snap.mapEffect ?? null },
      placedAdvances: [],
    };
  };
  c.renderer = {
    render: async (sceneState) => {
      // Production renderer drawMap cursor stage (0x4f71c -> 0x30a98).
      sceneState.map?.nativeCursorPaint?.();
      return { status: 'painted' };
    },
    renderMinimapOverlay: async () => 'painted',
    invalidate: () => {},
  };
  c.audioOwner = {
    snapshot: () => ({ ok: true, held: false, bgmKey: 'bgm:5' }),
    pauseBgm() {},
    deferBgmToRender: () => ({ id: 'loader-bgm' }),
    finishBgmRender: () => true,
    markNativeRoomReturn() {},
    markRoomTransition() {},
    nativeBgmPrepareProgress: () => null,
  };
  c.serviceNativeMapBgm = () => {};
  c.desiredTrackKey = () => 'bgm:5';
  c.nativeMapBgmKey = () => 'bgm:5';
  c.finishEntryBgm = () => {};
  c.playEffectSound = () => {};
  c.isOptionsAudioHeld = () => false;
  c.tickDialogueReveal = () => false;
  c.pendingScriptBgm = null;
  c.mapTitleText = id => `map:${id}`;
  c.paintOwner = c.createPaintOwner();

  const controller = c.createMinimapController({
    getSession: () => session,
    getSnapshot: live => live.snapshot(),
    buildPlan: () => ({ available: true, titles: [] }),
    getToken: () => c.request,
    isCurrent: token => c.request === token,
    timerRunning: () => c.timerRun.running,
    isSceneBusy: () => c.paintOwner.busy(),
    onPauseTimer: () => { c.pauseTimer(); c.noteMinimapPlaytimePause?.(); },
    onResumeTimer: () => { if (session.gamePack?.id !== 1) c.resumeTimer(); },
    onRestoreFrameRate: () => restoreFrameRate(c),
    syncChrome: () => {},
    focusClose: () => {},
    focusGame: () => {},
    repaintScene: () => {},
    notify: message => { throw new Error(message); },
    invalidateOverlay: () => {},
    paint: (plan, options) => c.paintNativeMinimap(plan, options),
  });
  c.minimapController = controller;
  c.ports.minimapController = controller;

  if (frameLoop) {
    c.timerRun = { running: false, endsAt: 0, remainingMs: 0, minutes: 0 };
    c.retainedNativePlaytimePaused = false;
    c.requestAnimationFrame = () => {};
  } else {
    c.frameLoop.nativeTimer = { period: c.gameTickMs };
  }

  const fixture = {
    c,
    session,
    controller,
    get now() { return now; },
    at(ms) { now = ms; return now; },
    advance(ms) { now += ms; return now; },
    /** The production HUD '*' path (GameFrame_checkTouchPoint *MAP band). */
    pressStar() {
      c.toggleMinimap();
      return controller.isOpen();
    },
    /** Queue the room OK (GameFrame_KeyPressed; consumed by the next Process). */
    pressOk() {
      return c.confirmAt(c.session.snapshot().cursor, -5);
    },
    /** One room Process (GameFrame_Process 0x3d784 -> gameStep). */
    stepRoom() {
      return c.gameStep(c.request);
    },
    /** One room Render's cursor stage: Cursor_drawCursor 0x30a98. */
    advanceRoomPaint() {
      const receipt = c.nativeCursorPaintReceipt(c.buildSceneState(session.snapshot()), true);
      if (!receipt) return { receipt: null, done: false };
      const done = c.finishNativeCursorPaint(receipt, c.request, { deferMenuClose: true });
      c.lastSnap = session.snapshot();
      return { receipt, done };
    },
    /** One owned minimap Render (MiniMap_Render 0x56598 -> paintNativeMinimap). */
    paintMinimap() {
      return controller.repaint();
    },
    standOn(x, y) {
      session.setCursorType(0);
      session.moveCursorImmediate(x, y, 'direct');
      session.refreshNativeCursorContact();
      c.lastSnap = session.snapshot();
      return session.nativeCursorInput?.contact ?? null;
    },
  };

  if (frameLoop) {
    /**
     * One production timer callback at the 55 ms room cadence. The room
     * Render's cursor stage is the only part the renderer stub cannot reach
     * (gameStep's renderGame is the fixture seam); the open minimap's Render
     * is inside frameLoop (controller.repaint -> paintNativeMinimap).
     */
    fixture.frame = async () => {
      now += 55;
      c.frameLoop(now);
      await settle();
      if (!controller.isOpen() && session.nativeCursorInput?.confirmation
        && session.wait === null) {
        fixture.advanceRoomPaint();
      }
      return now;
    };
    fixture.stepFrames = async (count, onFrame = null) => {
      for (let i = 0; i < count; i += 1) {
        const before = c.playtimeMs;
        await fixture.frame();
        if (onFrame) onFrame(i, c.playtimeMs - before);
      }
    };
  }

  return fixture;
}
