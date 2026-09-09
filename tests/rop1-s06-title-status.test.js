/**
 * S06-V02/S15-01/S17-01/S06-R30-02 (pack-1 status-line sweep): the
 * splash-to-title handoff, the Quit/main-menu title return and the
 * fresh-commit publish write no port-only sentence into the aria-live
 * #status line in pack 1; packs 2-6 keep theirs.
 *
 * Native (HandsOnFrame_Finalize 0x49098 -> TitleFrame_SetElementFunc
 * 0x5dd44; QuitMenu_Select 0x5b9a0 -> LoadFrame_setLoadWhat(5)
 * (LoadFrame_Process 0x4d758 loader 5 -> MenuFrame_SetElementFunc
 * 0x51ee4); LoadFrame_Process 0x4d774 loader 6): none of these paths
 * shows or emits any message.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { parse } from 'acorn';
import fs from 'node:fs';
import { fnSource } from './helpers/host-input-source.js';
import { SPLASH_COUNTER_LIMIT, splashReceiptCurrent } from '../src/ui/native-startup-splash.js';

const noop = () => {};
const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });

function attach(c, names) {
  vm.createContext(c);
  for (const name of names) {
    const node = ast.body.map((n) => (n.type === 'ExportNamedDeclaration' ? n.declaration : n))
      .find((n) => n?.type === 'FunctionDeclaration' && n.id.name === name);
    assert.ok(node, name);
    vm.runInContext(source.slice(node.start, node.end), c);
  }
  return c;
}

// ------------------------------------------------------------ backToTitle
function backHost(pack) {
  const notices = [];
  const el = () => ({ hidden: false });
  const c = attach({
    GAME_PACK: { id: pack }, request: 1,
    gate: { issue: () => 1, isCurrent: () => true },
    quickSaveGen: 1, pendingNativeQuitSave: null, quitSaveGen: 1, quickSaveState: null,
    detachChoiceOwner: noop, screen: 'game', halt: null,
    hideFrameError: noop, lastSnap: null, paintOwner: { reset: noop },
    pendingActions: [], menuRepaintWanted: null,
    portraits: { reset: noop }, placedSprites: { reset: noop },
    lastPlacedMapId: 1, lastDialogueKey: null, revealShown: 0, lastTick: 0,
    paused: false, stopTimer: noop, destroyMinigame: noop,
    closeNativeMenuSilent: noop, armedUseSlot: null, armedCombineSlot: null,
    transferDraft: null, useCursorArmed: false,
    minimapController: { forceClose: noop }, lastPanelSig: noop,
    titleBtn: el(), startBtn: el(), nextBtn: el(), pauseBtn: el(),
    liveEl: { textContent: 'stale' }, session: null,
    notify: (message) => notices.push(String(message)),
    ensureTrack: noop, syncChrome: noop,
    drawTitle: () => Promise.resolve(), reportError: () => { throw new Error('no title draw on the scheduled path'); },
    buildTitleMenu: noop, titleMenu: null, INSPECT: false,
  }, ['backToTitle']);
  return { c, notices };
}

test('title return writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = backHost(1);
  p1.c.backToTitle({ mainMenu: true, scheduledLoader: true });
  assert.equal(p1.c.screen, 'title', 'the title installs either way');
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on title return');

  const p2 = backHost(2);
  p2.c.backToTitle({ mainMenu: true, scheduledLoader: true });
  assert.equal(p2.c.screen, 'title', 'the title installs either way');
  assert.deepEqual(
    p2.notices, ['타이틀 화면입니다. 시작하면 이야기가 재생됩니다.'],
    'pack 2 still announces the title return',
  );
});

// ------------------------------------------------------ handoffSplash
function handoffHost(pack) {
  const notices = [];
  const splash = { presented: true, counter: SPLASH_COUNTER_LIMIT + 1, token: 1, retire() { this.retired = true; }, markFinished: () => true };
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    splash, splashArt: {}, splashTitleReady: true, screen: 'splash',
    titleFrame: 0, titleBlinkTick: 0, gameFrame: 0, flashlightPhase: 2, lastTick: 0,
    renderer: { invalidate: noop }, gate: { isCurrent: () => true },
    SPLASH_COUNTER_LIMIT, splashReceiptCurrent,
    startBtn: { disabled: true },
    gameTouchClock: () => 1000,
    lastPanelSig: null, syncChrome: noop, buildTitleMenu: noop,
    ensureTrack: noop, drawTitle: () => Promise.resolve(),
    reportError: (error) => { throw error; }, INSPECT: false,
    notify: (message) => notices.push(String(message)),
  });
  // splashLive is a production predicate; load the real one with the fakes.
  vm.runInContext(fnSource('splashLive'), c);
  vm.runInContext(fnSource('handoffSplashToTitle'), c);
  return { c, notices, splash };
}

test('splash handoff writes no status sentence in pack 1, keeps it in pack 2', () => {
  // The pack-1 arm also runs titleReady (which arms the start button).
  const p1 = handoffHost(1);
  assert.equal(p1.c.handoffSplashToTitle(1), true);
  assert.equal(p1.c.screen, 'title', 'the title installs either way');
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on the handoff');

  const p2 = handoffHost(2);
  assert.equal(p2.c.handoffSplashToTitle(1), true);
  assert.equal(p2.c.screen, 'title', 'the title installs either way');
  assert.deepEqual(
    p2.notices, ['타이틀 화면입니다. 시작하면 이야기가 재생됩니다.'],
    'pack 2 still announces the handoff',
  );
});

// -------------------------------------------------- fresh commit publish
function freshHost(pack) {
  const notices = [];
  const staged = {
    startNewGame() { this.started = true; },
    snapshot: () => ({ mapId: 105, wait: 'loader' }),
    started: false,
  };
  const el = () => ({ hidden: false });
  const c = vm.createContext({
    GAME_PACK: { id: pack }, request: 1,
    gate: { issue: () => 1, isCurrent: () => true },
    pendingFreshCommit: { stagedSession: staged },
    halt: null, lastSnap: null, lastMapId: null, pageIndex: 0, pagesCache: { key: null, pages: [] },
    lastGeometry: null, pendingActions: [], menuRepaintWanted: null,
    lastDialogueKey: null, portraits: { reset: noop }, placedSprites: { reset: noop },
    lastPlacedMapId: null, revealShown: 0, paused: false,
    stopTimer: noop, destroyMinigame: noop, closeNativeMenuSilent: noop, closeTitleMenuSilent: noop,
    destroyTerminalPresentations: noop, closeRankingOverlay: noop, closeExitOverlay: noop,
    terminalOccurrence: 1, playtimeMs: 123, lastPlaytimeTick: 456,
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false,
    minimapController: { forceClose: noop }, lastPanelSig: 'x',
    screen: 'title', titleBtn: el(), startBtn: el(), newcycleBtn: el(), pauseBtn: el(),
    syncChrome: noop, notify: (message) => notices.push(String(message)),
    dialogueKeyOf: () => null, ensureTrack: noop, trackKeyFor: () => 'bgm:1',
    pauseWithBoundary: (error) => { throw error; }, INSPECT: false,
  });
  loadFunctionsFresh(c);
  return { c, staged, notices };
}

function loadFunctionsFresh(c) {
  vm.runInContext(fnSource('commitPendingFreshCommit'), c);
}

test('fresh-commit publish writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = freshHost(1);
  p1.c.commitPendingFreshCommit();
  assert.equal(p1.staged.started, true, 'the staged session still publishes');
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on publish');

  const p2 = freshHost(2);
  p2.c.commitPendingFreshCommit();
  assert.equal(p2.c.session, p2.staged, 'the staged session still publishes (packs 2-6 publish without startNewGame)');
  assert.deepEqual(p2.notices, [
    '이야기를 시작합니다…',
    '이야기를 재생 중입니다. 터치/Enter/Space로 대사를 진행하세요.',
  ], 'pack 2 still announces the publish');
});
