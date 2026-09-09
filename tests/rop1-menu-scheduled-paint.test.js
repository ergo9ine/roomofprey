// Native ingame-options saved evidence: input-only and Process preserve the
// previous picture; only Render presents the changed menu/returned room.
// Real app helpers + VM below; clock/renderer are explicit unit-test doubles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession, GameHaltError } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import * as secondaryMenus from '../src/ui/native-secondary-menu.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { extractRoomHost, loadRoomModules, makeRoomHost, makeRecordingRenderer } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const modules = await loadRoomModules(root), noop = () => {};
const names = ['requestMenuPaint', 'closeNativeMenu', 'closeNativeMenuSilent', 'secondaryKey', 'secondaryKeyCode',
  'frameLoop', 'nextTickAnchor', 'renderGame', 'composeMenuFrame', 'createPaintOwner', 'createPlacedSpriteTracker',
  'overviewMenuOwnsPoint', 'beginOverviewMenuRender',
  'syncPlacedBank', 'startTimer', 'stopTimer', 'pauseTimer', 'resumeTimer', 'timerRemainingMs', 'shouldResumeTimer', 'tickTimer',
  'gameTouchClock', 'pendingQuickSaveIsCurrent', 'nativeTitleReturnOwnsInput', 'processNativeTitleReturn'];

function make(pack = 1) {
  const c = makeRoomHost(extractRoomHost(source), modules, 275, 206).ctx;
  const map = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: modules.spritesJson,
    imageDimensions: { 0: { w: 275, h: 206 } }, nativeRandom: createPack1NativeRandom() });
  session.loadMap(105); session.drainEffects();
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  const menu = createNativeMenu(); menu.open(0, { timerRunning: true });
  let now = 1000, delay = null, failNext = false;
  const commits = [], renderCalls = [], pending = [], notices = [];
  Object.assign(c, secondaryMenus, { session, maps: session.mapsById, request: 1, lastSnap: session.snapshot(),
    nativeMenu: menu, screen: 'game', paused: false, halt: false, appHidden: false, mg: null, secondary: null,
    miniLoaderOwner: null, pendingActions: [], pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    pendingNativeQuickSave: null, pendingNativeTitleReturn: null, quickSaveState: null,
    menuRepaintWanted: null, nativeCursorOwner: null, lastGeometry: null, pendingOverviewMenuPoint: null,
    gameTickMs: 55, lastTick: 1000, lastPlaytimeTick: 1000, lastMenuTick: 1000, lastQuickRetry: 0,
    playtimeMs: 0, menuTickCount: 0, MENU_CADENCE_MS: 50, Date: { now: () => now }, requestAnimationFrame: noop,
    timerRun: { running: false, minutes: 1, endsAt: 0, remainingMs: 12345 }, timerExpired: false,
    gate: { isCurrent: token => token === c.request }, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, quickSaveRetryDue: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    minimapController: { isOpen: () => false }, revalidateMenuOwnership: noop,
    closeSecondary: () => { c.secondary = null; }, clearMenuDrafts: noop,
    syncChrome: noop, focusCanvas: noop, ensureNativeMenuLayer: () => null,
    paintSessionAcquisitionOverlay: async () => {}, nativeMenuArtAvailable: () => true,
    runSecondaryEffect: noop, requestTitlePaint: () => { throw Error('Unexpected title paint'); },
    preflightMenuComposition: async () => {
      const live = menu.snapshot();
      return { status: 'ready', prepared: { ...live, secondary: c.secondary,
        overviewPoint: c.pendingOverviewMenuPoint, overviewPaintTab: live.tab } };
    },
    commitMenuComposition: plan => {
      const live = menu.snapshot();
      if (!live.open || live.epoch !== plan.epoch || live.rev !== plan.rev) return 'stale';
      commits.push({ clock: now, tab: live.tab }); return 'painted';
    },
    notify: message => { notices.push(message); }, pauseWithBoundary: error => { throw error; },
    reportError: error => { throw error; }, GameHaltError, OpeningHaltError: class extends Error {},
  });
  vm.runInContext(extractHostFunctions(source, names).source, c);
  c.paintOwner = c.createPaintOwner(); c.placedSprites = c.createPlacedSpriteTracker();
  c.renderer = makeRecordingRenderer(modules).renderer;
  const renderScene = c.renderer.render.bind(c.renderer);
  c.renderer.render = async scene => {
    renderCalls.push({ clock: now, menu: menu.isOpen(), remaining: c.timerRemainingMs() });
    if (delay) { const task = delay; delay = null; await task; }
    if (failNext) { failNext = false; return { status: 'stale' }; }
    return renderScene(scene);
  };
  const render = c.renderGame;
  c.renderGame = (...args) => { const task = render(...args); pending.push(task); return task; };
  const flush = async () => { while (pending.length) await Promise.all(pending.splice(0)); };
  return { c, session, menu, commits, renderCalls, flush, setTime: value => { now = value; },
    frame: async value => { now = value; c.frameLoop(value); await flush(); },
    delayNext: () => { let release; delay = new Promise(resolve => { release = resolve; }); return release; },
    failNext: () => { failNext = true; } };
}

test('menu movement and actual optionsKey change state without painting before the due menu tick', async () => {
  const h = make(); h.menu.move('down'); h.c.requestMenuPaint(1);
  assert.equal(h.menu.snapshot().tab, 1); await h.flush(); assert.equal(h.renderCalls.length, 0);
  await h.c.renderGame(1); assert.equal(h.renderCalls.length, 0, 'direct incidental paint cannot bypass request guard');
  const owner = secondaryMenus.createMenuOwner('options');
  h.c.secondary = { kind: 'options', phase: 'ingame', owner,
    leaf: secondaryMenus.createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], owner }) };
  h.c.secondaryKey('left'); assert.equal(h.c.secondary.leaf.values[0], 0);
  await h.flush(); assert.equal(h.renderCalls.length, 0);
  await h.frame(1049); assert.equal(h.renderCalls.length, 0);
  await h.frame(1050); assert.equal(h.renderCalls.length, 1); assert.equal(h.commits.length, 1);
  assert.equal(h.c.menuRepaintWanted, null); assert.equal(h.c.timerRemainingMs(), 12345);
});

test('input during a busy scheduled menu paint retries only on the following due tick', async () => {
  const h = make(), release = h.delayNext();
  h.setTime(1050); h.c.frameLoop(1050); await Promise.resolve(); await Promise.resolve();
  assert.equal(h.c.paintOwner.busy(), true);
  h.menu.move('down'); h.c.requestMenuPaint(1); const wanted = h.c.menuRepaintWanted;
  release(); await h.flush();
  assert.equal(h.renderCalls.length, 1); assert.equal(h.commits.length, 0, 'old revision cannot commit');
  assert.equal(h.c.menuRepaintWanted.rev, wanted.rev);
  await h.frame(1099); assert.equal(h.renderCalls.length, 1);
  await h.frame(1100); assert.equal(h.renderCalls.length, 2); assert.equal(h.commits.length, 1);
  assert.equal(h.commits[0].tab, 1);
});

for (const remaining of [12345, 0]) test(`close holds room repaint until the due Process/Render with remaining=${remaining}`, async () => {
  const h = make(); h.c.timerRun.remainingMs = remaining; h.c.closeNativeMenu();
  const reservation = h.c.menuRepaintWanted;
  assert.equal(reservation.returnToRoom, true); assert.equal(reservation.session, h.session);
  await h.flush(); await h.c.renderGame(1); await h.c.renderGame(0, null, true);
  assert.equal(h.renderCalls.length, 0); assert.equal(h.c.menuRepaintWanted, reservation);
  await h.frame(1049); assert.equal(h.renderCalls.length, 0); assert.equal(h.c.timerRun.running, false);
  await h.frame(1050); assert.equal(h.renderCalls.length, 1); assert.equal(h.c.menuRepaintWanted, null);
  assert.equal(h.c.timerRun.running, remaining > 0); assert.equal(h.c.timerRemainingMs(), remaining);
  await h.frame(1105); assert.equal(h.c.timerRemainingMs(), Math.max(0, remaining - 55));
});

test('failed scheduled return keeps its reservation; silent teardown clears it even after the menu closed', async () => {
  const h = make(); h.c.closeNativeMenu(); const reservation = h.c.menuRepaintWanted;
  h.failNext(); await h.frame(1050); assert.equal(h.renderCalls.length, 1);
  assert.equal(h.c.menuRepaintWanted, reservation);
  await h.c.renderGame(1); assert.equal(h.renderCalls.length, 1);
  await h.frame(1105); assert.equal(h.renderCalls.length, 2); assert.equal(h.c.menuRepaintWanted, null);
  h.menu.open(0); h.c.closeNativeMenu(); assert.equal(h.c.menuRepaintWanted.returnToRoom, true);
  assert.equal(h.c.closeNativeMenuSilent(), false); assert.equal(h.c.menuRepaintWanted, null);
});

test('other packs retain input-time menu painting and ordinary close repaint', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = make(pack); h.menu.move('down'); h.c.requestMenuPaint(1); await h.flush();
    assert.equal(h.renderCalls.length, 1); assert.equal(h.commits[0].tab, 1);
    h.c.closeNativeMenu(); await h.flush(); assert.equal(h.renderCalls.length, 2);
    assert.equal(h.c.menuRepaintWanted, null);
  }
});
