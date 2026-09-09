// Controlled actual-host/VM regression probes. Maps and clock are synthetic;
// Canvas/image decoding, audio, and typewriter are explicit doubles. The actual
// app Process/Render helpers and Renderer own cursor completion. These are neither an
// APK playthrough nor evidence of native/web framebuffer parity.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession, GameHaltError } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { extractRoomHost, loadRoomModules, makeRoomHost, makeRecordingRenderer } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const modules = await loadRoomModules(root);
const noop = () => {};
const plain = value => JSON.parse(JSON.stringify(value));

function room() {
  const map = (id, entry) => ({ id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }, { id: 2, hex: '02' }, { id: 3, hex: '03' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: entry },
      { id: 2, hex: '196a' }, { id: 3, hex: '25ff00' }] },
    strings: { entries: [{ id: 0, text: 'TIMER OWNER' }] } });
  const session = new GameSession({ mapsJson: { maps: [map(105, ''), map(106, '25ff00')] },
    spritesJson: modules.spritesJson, imageDimensions: { 0: { w: 275, h: 206 } },
    nativeRandom: createPack1NativeRandom() });
  session.loadMap(105);
  session.drainEffects();
  // Synthetic timer-owner fixture: keep edge placement outside touch-scroll.
  // Actual Pack1 touch camera reservation is covered by its dedicated regressions.
  session.camera = { x: 0, y: 0 };
  session.game.edgeMap[2] = 2;
  return session;
}

function make(appSource = source) {
  const { ctx: c } = makeRoomHost(extractRoomHost(appSource), modules, 275, 206);
  const session = room(), menu = createNativeMenu();
  let now = 1000;
  const paints = [], steps = [], notices = [], pending = [];
  menu.open(0, { timerRunning: true });
  Object.assign(c, modules.actions, { session, maps: session.mapsById, request: 1,
    lastSnap: session.snapshot(), nativeMenu: menu, screen: 'game', paused: false,
    halt: false, appHidden: false, mg: null, secondary: null, miniLoaderOwner: null,
    pendingActions: [], pendingRoomTimerResume: null, menuRepaintWanted: null, lastGeometry: null,
    nativeCursorOwner: null, pendingNativeMenuOpen: null, pendingOverviewMenuPoint: null,
    pendingNativeQuickSave: null, pendingNativeQuitSave: null, pendingNativeTitleReturn: null, quickSaveState: null,
    gameTickMs: 55, lastTick: 1000, lastPlaytimeTick: 1000, lastMenuTick: 1000,
    retainedNativePlaytimePaused: true,
    lastQuickRetry: 0, playtimeMs: 0, menuTickCount: 0, MENU_CADENCE_MS: 50,
    Date: { now: () => now }, requestAnimationFrame: noop,
    timerRun: { running: false, minutes: 5, endsAt: 0, remainingMs: 12345 }, timerExpired: false,
    gate: { isCurrent: token => token === c.request },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false, quickSaveRetryDue: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    closeSecondary: () => { c.secondary = null; }, clearMenuDrafts: noop,
    syncChrome: noop, focusCanvas: noop, ensureNativeMenuLayer: () => null,
    minimapController: { isOpen: () => false, isPainting: () => false, repaint: async () => {} }, revalidateMenuOwnership: noop,
    paintSessionAcquisitionOverlay: async () => {}, nativeMenuArtAvailable: () => true,
    composeMenuFrame: async ({ renderRoom }) => {
      const live = menu.snapshot();
      const prepared = { ...live, secondary: c.secondary,
        overviewPoint: c.pendingOverviewMenuPoint, overviewPaintTab: live.tab };
      return await renderRoom(prepared) ? 'painted' : 'stale';
    },
    tickDialogueReveal: noop, notify: message => notices.push(message),
    pauseWithBoundary: error => { throw error; }, reportError: error => { throw error; },
    // Pack1 room paint: drawMap owns Cursor_drawCursor completion only under the Pack1 boundary flags.
    GAME_PACK: { id: 1, audio: null },
    GameHaltError, OpeningHaltError: class OpeningHaltError extends Error {},
  });
  vm.runInContext(extractHostFunctions(appSource, [
    'closeNativeMenu', 'closeNativeMenuSilent', 'startTimer', 'stopTimer', 'pauseTimer',
    'timerRemainingMs', 'shouldResumeTimer', 'resumeTimer', 'tickTimer',
    'nextTickAnchor', 'frameLoop', 'confirmAt', 'runAction', 'afterResume',
    'consumeEntryEffects', 'tapUsesItem', 'shouldPauseTimerOnConfirm',
    'createPaintOwner', 'createPlacedSpriteTracker', 'syncPlacedBank', 'renderGame',
    'overviewMenuOwnsPoint', 'beginOverviewMenuRender',
    'currentNativeCursorOwner', 'queueNativeWorldPoint', 'consumeNativeWorldPoint',
    'processNativeCursorInput', 'nativeCursorPaintReceipt', 'finishNativeCursorPaint',
    'gameTouchClock', 'pendingQuickSaveIsCurrent', 'nativeTitleReturnOwnsInput', 'processNativeTitleReturn',
    'processNativeQuitSaveRender',
  ]).source, c);
  c.paintOwner = c.createPaintOwner(); c.placedSprites = c.createPlacedSpriteTracker();
  const rec = makeRecordingRenderer(modules); c.renderer = rec.renderer;
  const renderScene = c.renderer.render.bind(c.renderer);
  c.renderer.render = async scene => {
    const motion = plain(c.session.snapshot().nativeCursorInput?.confirmation ?? null);
    const result = await renderScene(scene);
    paints.push({ clock: now, remaining: c.timerRemainingMs(), motion, status: result.status });
    return result;
  };
  const render = c.renderGame;
  c.renderGame = (...args) => { const promise = render(...args); pending.push(promise); return promise; };
  const flush = async () => { while (pending.length) await Promise.all(pending.splice(0)); };
  const tick = session.tick.bind(session);
  session.tick = () => { steps.push({ clock: now, running: c.timerRun.running,
    remaining: c.timerRemainingMs() }); return tick(); };
  assert.equal(c.isRoomIdle(session.snapshot()), true);
  return { c, session, menu, paints, steps, notices, flush, setTime: value => { now = value; },
    frame: async value => { now = value; c.frameLoop(value); await flush(); } };
}

async function edge(h, at = 1020) {
  await h.flush(); // finish the incidental menu-close paint before any input
  // Synthetic unit-room placement, not a pointer-move or earned-route claim.
  h.c.session.touchMoveTo(4, 100); h.c.lastSnap = h.c.session.snapshot();
  h.setTime(at);
  h.c.confirmAt(h.c.lastSnap.cursor);
  assert.equal(h.c.session.snapshot().wait, null, 'callback only reserves OK; it cannot dispatch the edge');
  assert.equal(h.c.session.nativeCursorInput.key.kind, 'ok');
  assert.equal(h.c.session.nativeCursorInput.confirmation, null);
  assert.equal(h.c.session.snapshot().error, null);
  assert.equal(h.notices.some(value => value.includes('실패')), false, 'no hidden runAction exception');
}

async function footPaints(h, first = 1055) {
  for (let index = 0; index < 8; index++) {
    await h.frame(first + index * 55);
    assert.equal(h.paints.at(-1).status, 'painted');
    assert.equal(h.paints.at(-1).motion.mode, 'foot');
    assert.equal(h.paints.at(-1).motion.frame, index);
    assert.equal(h.c.session.snapshot().wait, index === 7 ? 'yield' : null,
      'only the eighth successfully painted cursor dispatches the real edge event');
  }
}

test('close -> stored OK -> due Process -> eight foot paints -> edge keeps the resumed timer live', async () => {
  const h = make();
  h.c.closeNativeMenu();
  const receipt = h.c.pendingRoomTimerResume;
  assert.equal(receipt.session, h.session);
  assert.equal(receipt.timer, h.c.timerRun);
  await edge(h);
  assert.equal(h.c.pendingRoomTimerResume, receipt);
  assert.equal(h.c.timerRun.running, false);
  await h.frame(1049);
  assert.equal(h.steps.length, 0);
  await footPaints(h, 1050);
  assert.deepEqual(h.steps[0], { clock: 1050, running: true, remaining: 12345 });
  assert.deepEqual(h.steps.map(step => step.remaining), [12345, 12290, 12235, 12180, 12125, 12070, 12015, 11960]);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.c.timerRun.endsAt, 13395);
  await h.frame(1490);
  assert.equal(h.session.snapshot().wait, 'loader');
  assert.equal(h.session.pendingLoader.kind, 7);
  await h.frame(1545);
  assert.equal(h.session.snapshot().mapId, 106);
  assert.equal(h.session.snapshot().wait, 'dialogue');
  assert.equal(h.c.timerRemainingMs(), 11850);
  assert.equal(h.c.timerRun.endsAt, 13395, 'the receipt resumes once, not at every loader/event tick');
});

test('negative control missing Process resume leaves all eight paints and the edge dialogue paused', async () => {
  // Disable only the room Process gas resume (0x3dde4). The separate
  // playtime receipt and EventMgr Null Process policy remain intact,
  // so this negative control stays timer-specific.
  const needle = 'session.gamePack?.id === 1 && isRoomIdle(snap) && !timerRun.running';
  assert.equal(source.split(needle).length, 2);
  const h = make(source.replace(needle, 'false && isRoomIdle(snap) && !timerRun.running'));
  h.c.closeNativeMenu(); await edge(h); await footPaints(h); await h.frame(1495); await h.frame(1550);
  assert.equal(h.steps.every(step => !step.running && step.remaining === 12345), true);
  assert.equal(h.session.snapshot().wait, 'dialogue');
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), 12345, 'this is the caught regression, not the native contract');
});

// MyTimer_setTimerAfterPaint 0x56778; Approved ROP1-B133 (S21-V01): the 350ms-late period-50 menu
// callback (1500, due 1150) rearms from the scheduled boundary (delay 30, due 1530), not from
// actual start (due 1550). S21-01 (round 17): closing the notebook switches only
// MyTimer_setFrameRate 0x566e8's stored period; the armed alarm keeps its 1530 due, so
// MIDASKernelManager::timerLoop 0x69144..0x69224 admits the next Process at strict now + 10 > 1530.
test('menu cadence and a long menu gap charge no gas or VM ticks; close resumes at the next due Process', async () => {
  const h = make();
  await h.frame(1050); await h.frame(1100); await h.frame(1500);
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.steps.length, 0);
  assert.equal(h.paints.length, 3, 'the long gap produces one menu paint, not catch-up frames');
  assert.equal(h.c.menuTickCount, 3);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), 12345);
  assert.equal(h.c.playtimeMs, 0);
  h.c.closeNativeMenu(); await edge(h, 1520);
  await h.frame(1520);
  assert.equal(h.steps.length, 0, 'now + 10 === due waits after the period switch');
  assert.equal(h.c.timerRemainingMs(), 12345);
  await footPaints(h, 1521);
  assert.deepEqual(h.steps[0], { clock: 1521, running: true, remaining: 12345 });
  assert.equal(h.c.timerRun.endsAt, 13866);
  assert.equal(h.c.timerRemainingMs(), 11960);
});

test('a new pause cancels the receipt, but a later ordinary idle Process can resume independently', async () => {
  const h = make(); h.c.closeNativeMenu();
  const timer = h.c.timerRun;
  h.c.pauseTimer();
  assert.equal(h.c.timerRun, timer, 'no timer identity change is needed for a new pause');
  assert.equal(h.c.pendingRoomTimerResume, null);
  await edge(h);
  assert.equal(h.c.timerRun.running, false);
  await h.frame(1055);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.deepEqual(h.steps[0], { clock: 1055, running: true, remaining: 12345 });
  assert.equal(h.session.snapshot().wait, null, 'edge has not dispatched after just one foot paint');
});

test('hotspot OK counts down through four examine paints, then pauses exactly at dispatch', async () => {
  const h = make(); h.c.closeNativeMenu();
  await h.flush();
  h.session.game.zones = [{ x: 90, y: 90, w: 30, h: 30, eventId: 3, enabled: true }];
  h.session.touchMoveTo(100, 100); h.c.lastSnap = h.session.snapshot();
  h.setTime(1020); h.c.confirmAt(h.c.lastSnap.cursor);
  assert.equal(h.session.snapshot().wait, null);
  for (let index = 0; index < 4; index++) {
    await h.frame(1055 + index * 55);
    assert.equal(h.paints.at(-1).motion.mode, 'examine');
    assert.equal(h.paints.at(-1).motion.frame, index);
    assert.equal(h.c.timerRun.running, index !== 3);
    assert.equal(h.session.snapshot().wait, index === 3 ? 'dialogue' : null);
  }
  assert.equal(h.session.snapshot().wait, 'dialogue');
  assert.equal(h.c.pendingRoomTimerResume, null);
  await h.frame(1275);
  // EventMgr_OnMsgEvent0x37810 installs Null Process; only a later
  // GameFrame_Process0x3dde4 may resume the hotspot's pause.
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), 12180, 'three 55ms intervals before completion are charged once');
});

test('ROP1 hotspot with no dispatched event pauses at paint and resumes without charging the next 55ms Process', async () => {
  const h = make(); h.c.closeNativeMenu();
  await h.flush();
  h.session.game.zones = [{ x: 90, y: 90, w: 30, h: 30, eventId: 99, enabled: true }];
  const inspect = h.session.inspect.bind(h.session), attempts = [];
  h.session.inspect = eventId => {
    const dispatched = inspect(eventId);
    attempts.push({ eventId, dispatched });
    return dispatched;
  };
  h.session.touchMoveTo(100, 100); h.c.lastSnap = h.session.snapshot();
  h.setTime(1020); h.c.confirmAt(h.c.lastSnap.cursor);
  for (let index = 0; index < 4; index++) {
    await h.frame(1055 + index * 55);
    assert.equal(h.paints.at(-1).motion.mode, 'examine');
    assert.equal(h.paints.at(-1).motion.frame, index);
    assert.equal(h.c.timerRun.running, index !== 3);
    assert.equal(h.session.snapshot().wait, null);
  }
  assert.deepEqual(attempts, [{ eventId: 99, dispatched: false }]);
  assert.equal(h.c.timerRemainingMs(), 12180);
  await h.frame(1275);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.c.timerRemainingMs(), 12180, 'next ordinary Process resumes the saved amount');
  await h.frame(1330);
  assert.equal(h.c.timerRemainingMs(), 12125, 'only the following 55ms interval is charged');
  assert.equal(attempts.length, 1, 'no extra confirmation is sent by the clock resume');
});

for (const [name, replace] of [
  ['request', h => { h.c.request = 2; }],
  ['timer with equal scalar values', h => { h.c.timerRun = { ...h.c.timerRun }; }],
  ['session with equal map state', h => {
    h.c.session = room(); h.c.maps = h.c.session.mapsById; h.c.lastSnap = h.c.session.snapshot();
  }],
]) test(`old receipt is discarded for a new ${name}; the new idle owner resumes on its own Process`, async () => {
  const h = make(); h.c.closeNativeMenu(); await h.flush(); replace(h); await edge(h);
  assert.equal(h.c.timerRun.running, false);
  // Keep resumeTimer blocked for one real Process so its success cleanup
  // cannot conceal a missing old-receipt identity check.
  h.c.secondary = { kind: 'char' };
  await h.frame(1055);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), 12345);
  assert.equal(h.c.session.nativeCursorInput.confirmation.frame, 1);
  h.c.secondary = null;
  await h.frame(1110);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.c.timerRun.endsAt, 13455);
  assert.equal(h.c.session.snapshot().wait, null);
  assert.equal(h.c.session.nativeCursorInput.confirmation.frame, 2);
});

test('stopped gas is not revived by any of the eight foot paints or the loader', async () => {
  const h = make(); h.c.closeNativeMenu(); h.c.stopTimer(); await edge(h); await footPaints(h);
  await h.frame(1495); await h.frame(1550);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRemainingMs(), 0);
  assert.equal(h.c.pendingRoomTimerResume, null);
});

test('a newly started timer is not re-anchored by the old menu-return receipt or foot completion', async () => {
  const h = make(); h.c.closeNativeMenu(); h.setTime(1010); h.c.startTimer(2, 1);
  const timer = h.c.timerRun;
  await edge(h); await footPaints(h);
  assert.equal(h.c.timerRun, timer);
  assert.equal(h.c.timerRun.endsAt, 121010);
  assert.equal(h.c.timerRemainingMs(), 119570);
  assert.equal(h.c.pendingRoomTimerResume, null);
});

test('silent lifecycle close clears the receipt without suppressing later ordinary idle resume', async () => {
  const h = make(); h.c.closeNativeMenu();
  assert.equal(h.c.closeNativeMenuSilent(), false);
  assert.equal(h.c.pendingRoomTimerResume, null);
  await edge(h);
  assert.equal(h.c.timerRun.running, false);
  await h.frame(1055);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.c.timerRun.endsAt, 13400);
});

for (const [name, block, release] of [
  ['quicksave', h => { h.c.quickSaveOwnsInput = () => true; }, h => { h.c.quickSaveOwnsInput = () => false; }],
  ['minimap', h => { h.c.minimapController.isOpen = () => true; }, h => { h.c.minimapController.isOpen = () => false; }],
  ['error presentation', h => { h.c.frameErrorOwnsGameplay = () => true; }, h => { h.c.frameErrorOwnsGameplay = () => false; }],
]) test(`same-owner queued edge survives ${name} without consuming time, a VM tick, or a cursor paint`, async () => {
  const h = make(); h.c.closeNativeMenu(); await edge(h);
  const receipt = h.c.pendingRoomTimerResume;
  const paintCount = h.paints.length;
  block(h); await h.frame(1055);
  assert.equal(h.steps.length, 0);
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.pendingRoomTimerResume, receipt);
  assert.equal(h.paints.length, paintCount);
  assert.equal(h.session.nativeCursorInput.confirmation, null);
  release(h); await footPaints(h, 1110);
  assert.deepEqual(h.steps[0], { clock: 1110, running: true, remaining: 12345 });
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.c.timerRun.endsAt, 13455);
  assert.equal(h.c.timerRemainingMs(), 11960);
});

test('blocked secondary modal does not consume receipt and resumes once after release', async () => {
  const h = make(); h.c.closeNativeMenu(); await edge(h);
  const receipt = h.c.pendingRoomTimerResume;
  h.c.secondary = { kind: 'char' }; await h.frame(1055);
  assert.equal(h.steps[0].running, false);
  assert.equal(h.c.pendingRoomTimerResume, receipt);
  h.c.secondary = null; await h.frame(1110);
  assert.equal(h.steps[1].running, true);
  assert.equal(h.steps[1].remaining, 12345);
  assert.equal(h.c.pendingRoomTimerResume, null);
  assert.equal(h.c.timerRun.endsAt, 13455);
});
