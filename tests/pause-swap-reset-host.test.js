/** Source-host swap/reset + busy-refusal consumers (no browser, no app boot).
 *
 * Browser scope (`pause-resume-remount`, kept ID/budget) proves ONLY the
 * native busy-notebook refusal during opening dialogue plus real
 * save/Quit/fresh-deletion/remount/progress. Pause/resume/reset mechanics
 * are proven HERE against actual production bodies extracted from
 * `src/app.js` / `src/game/vm.js` (never re-typed, never imported):
 * the real `swapSession` replacement/reset path runs with an old paused
 * session/nonzero tick and a distinct new session then feeds the SAME
 * consumer — the ACTUAL extracted `frameLoop` — with spies only for
 * external scheduler/renderer/gameStep/teardown work (never the
 * frameLoop/swap/reset bodies themselves). A due clock steps the new
 * session exactly once; old paused state blocks; in-memory removal of
 * the swap paused-reset blocks the SAME consumer. The busy chain binds
 * the ACTUAL extracted `GameSession.returnToMenu` (plus the actual
 * `throwIfBlocked`/`endEventToIdle`) into the live session used by the
 * ACTUAL `menuFromGame`→`runAction` bodies, with a queued active event
 * and `wait=null` isolating the first busy guard; excising only that
 * first throw in-memory lets the SAME chain reach `backToTitle` exactly
 * once. No VM source file edits; every mutation is an in-memory string.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { trackNativeNotebookColor } from '../src/game/native-notebook-color.js';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const vmSource = fs.readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');

function unwrap(node) {
  return node?.type === 'ExportNamedDeclaration' ? node.declaration : node;
}
function walk(node, fn) {
  if (!node || typeof node !== 'object') return;
  if (node.type) fn(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((child) => walk(child, fn));
    else if (value && typeof value === 'object') walk(value, fn);
  }
}
function appFnMap() {
  const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' });
  const map = new Map();
  for (const item of ast.body) {
    const node = unwrap(item);
    if (node?.type === 'FunctionDeclaration' && node.id?.name) {
      if (map.has(node.id.name)) throw new Error(`ambiguous source function ${node.id.name}`);
      map.set(node.id.name, node);
    }
  }
  return map;
}
const appFns = appFnMap();
function appSlice(name) {
  const fn = appFns.get(name);
  assert.ok(fn, `missing actual source ${name}`);
  return appSource.slice(fn.start, fn.end);
}

// Names served by sandbox spies/stubs (external scheduler, renderer,
// gameStep, teardown/chrome work, terminal probes); never extracted, so
// the real bodies under test always resolve to the doubles — while
// frameLoop/swapSession/stopTimer/tickTimer/quickSaveOwnsInput and the
// pure mappers always resolve to actual production sources.
const SPY_NAMES = new Set([
  'gameStep', 'renderGame', 'requestAnimationFrame', 'ensureTrack', 'syncChrome',
  'buildInspector', 'destroyMinigame', 'closeNativeMenuSilent', 'closeTitleMenuSilent',
  'notify', 'reportError', 'pauseWithBoundary', 'backToTitle',
  'terminalBlocksSessionReplacement', 'terminalOwnsCanvas', 'hasTypedTerminalPending',
]);

// Actual production sources for the seed names plus everything they call
// that is neither a spy-served external nor a mock-provided value.
// Definitions never execute at load; unresolved names fail closed loudly
// only if an executed path touches them.
function collectReal(seed) {
  const seen = new Set();
  const ordered = [];
  const visit = (name) => {
    if (seen.has(name) || SPY_NAMES.has(name)) return;
    const fn = appFns.get(name);
    if (!fn) return;
    seen.add(name);
    ordered.push(name);
    walk(fn, (node) => {
      if (node.type === 'CallExpression' && node.callee?.type === 'Identifier') visit(node.callee.name);
    });
  };
  seed.forEach(visit);
  return ordered.map((n) => appSource.slice(appFns.get(n).start, appFns.get(n).end)).join('\n');
}

// Actual GameSession methods extracted from src/game/vm.js (never edited).
function vmMethod(name) {
  const ast = parse(vmSource, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  walk(ast, (node) => {
    if (node.type === 'MethodDefinition' && node.key?.name === name) found = node;
  });
  assert.ok(found, `actual VM method ${name} extracted`);
  const params = found.value.params.map((p) => vmSource.slice(p.start, p.end)).join(',');
  const body = vmSource.slice(found.value.body.start + 1, found.value.body.end - 1);
  return { name, params, body };
}
const vmThrowIfBlocked = vmMethod('throwIfBlocked');
const vmEndEventToIdle = vmMethod('endEventToIdle');
const vmReturnToMenu = vmMethod('returnToMenu');
assert.ok(vmReturnToMenu.body.includes('event busy'), 'production first busy guard present');
assert.ok(vmReturnToMenu.body.includes('cannot leave wait'), 'production second wait guard present');

// --- Shared swap + frameLoop sandbox (actual bodies, external spies) ---

function makeFrameSandbox({ swapSource = null } = {}) {
  const calls = {
    gameStep: [], raf: 0, renderGame: 0, destroyMinigame: 0,
    closeNativeMenuSilent: 0, closeTitleMenuSilent: 0, audioReset: 0, paintReset: 0,
    minimapForceClose: 0, ensureTrack: 0, syncChrome: 0, notify: [],
    pauseWithBoundary: 0, backToTitle: 0,
  };
  let requestId = 7;
  const oldSession = {
    id: 'old-paused-session',
    snapshot: () => ({ mapId: 0, wait: 'dialogue' }),
  };
  const newSession = {
    id: 'new-fresh-session',
    snapshot: () => ({ mapId: 105, wait: null, queue: [] }),
  };
  const sandbox = {
    Date,
    trackNativeNotebookColor,
    screen: 'game',
    session: oldSession,
    halt: null,
    paused: true,
    GAME_PACK: { id: 0 },
    lastTick: 424242,
    gameTickMs: 50,
    pendingNativeTitleReturn: null,
    pendingRoomTimerResume: null,
    timerRun: { running: true, endsAt: 999999, remainingMs: 4242, minutes: 1 },
    timerExpired: false,
    lastSnap: { mapId: 0, wait: 'dialogue' },
    lastMapId: 0,
    lastDialogueKey: 'old',
    pageIndex: 4,
    pagesCache: { key: 'k', pages: [1] },
    revealShown: 2,
    gameFrame: 9,
    lastMenuTick: 0,
    lastQuickRetry: 0,
    lastPlaytimeTick: 0,
    playtimeMs: 0,
    mg: null,
    pendingActions: [{ label: 'stale' }],
    menuRepaintWanted: { epoch: 1 },
    playingBgmKey: 'bgm:9',
    bgmPlayOk: false,
    lastGeometry: { x: 1 },
    lastPanelSig: 'sig',
    lastPlacedMapId: 0,
    armedUseSlot: 1,
    armedCombineSlot: 2,
    transferDraft: { x: 1 },
    useCursorArmed: true,
    request: requestId,
    gate: { issue: () => { requestId += 1; return requestId; }, isCurrent: () => true },
    quickSaveGen: 3,
    quickSaveState: { gen: 3, phase: 1 },
    nativeMenu: { isOpen: () => false, snapshot: () => ({ epoch: 1, rev: 1 }) },
    MENU_ACTION_ALLOW: new Set(['menu']),
    minimapOpen: true,
    minimapController: {
      isOpen: function () { return sandbox.minimapOpen; },
      forceClose: function () { calls.minimapForceClose += 1; sandbox.minimapOpen = false; },
    },
    audioOwner: { resetSession: () => { calls.audioReset += 1; } },
    paintOwner: {
      reset: () => { calls.paintReset += 1; },
      busy: () => false,
    },
    portraits: { reset: () => {} },
    placedSprites: { reset: () => {} },
    OpeningHaltError: class OpeningHaltError extends Error {},
    GameHaltError: class GameHaltError extends Error {},
    gameStep: (token) => { calls.gameStep.push(token); },
    renderGame: () => { calls.renderGame += 1; },
    requestAnimationFrame: () => { calls.raf += 1; },
    destroyMinigame: () => { calls.destroyMinigame += 1; },
    closeNativeMenuSilent: () => { calls.closeNativeMenuSilent += 1; },
    closeTitleMenuSilent: () => { calls.closeTitleMenuSilent += 1; },
    ensureTrack: () => { calls.ensureTrack += 1; },
    syncChrome: () => { calls.syncChrome += 1; },
    notify: (t) => { calls.notify.push(String(t)); },
    reportError: () => {},
    pauseWithBoundary: () => { calls.pauseWithBoundary += 1; },
    backToTitle: () => { calls.backToTitle += 1; },
    terminalBlocksSessionReplacement: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    INSPECT: false,
    buildInspector: () => { throw new Error('must not build inspector when INSPECT is false'); },
  };
  const context = vm.createContext(sandbox);
  const swapDef = swapSource ?? appSlice('swapSession');
  const defs = [
    swapDef,
    collectReal(['frameLoop', 'stopTimer', 'quickSaveOwnsInput', 'tickTimer', 'trackKeyFor', 'dialogueKeyOf']),
  ].join('\n');
  vm.runInContext(defs, context);
  return { calls, context, sandbox, oldSession, newSession };
}

test('actual swapSession then actual frameLoop steps the new session exactly once', () => {
  const { calls, context, sandbox, newSession } = makeFrameSandbox();
  sandbox.__newSession = newSession;
  vm.runInContext('swapSession(__newSession, {})', context);
  assert.equal(vm.runInContext('paused', context), false, 'actual reset clears paused');
  assert.equal(vm.runInContext('timerRun.running', context), false, 'actual stopTimer halts the clock');
  assert.equal(vm.runInContext('session.id', context), 'new-fresh-session', 'session replaced');
  assert.equal(vm.runInContext('quickSaveState', context), null, 'quicksave ownership cleared');
  assert.ok(calls.destroyMinigame >= 1, 'minigame torn down');
  assert.ok(calls.minimapForceClose >= 1, 'minimap force-closed');
  // The SAME consumer: the actual extracted frameLoop with a due clock.
  // The stale pre-swap tick (424242) is long past, so one due frame must
  // reach the new session's gameStep exactly once (spy records tokens).
  vm.runInContext('frameLoop(500000)', context);
  assert.deepEqual([...calls.gameStep], [vm.runInContext('request', context)], 'due frame steps the new session once');
  assert.equal(calls.pauseWithBoundary, 0, 'no halt boundary on the clean step');
});

test('old paused state blocks the same actual frameLoop consumer', () => {
  const { calls, context, sandbox, newSession } = makeFrameSandbox();
  sandbox.__newSession = newSession;
  vm.runInContext('swapSession(__newSession, {})', context);
  calls.gameStep.length = 0;
  // Simulate the stale pause leaking: the SAME actual frameLoop must now
  // freeze the frame (re-anchor, no catch-up) instead of stepping.
  vm.runInContext('paused = true', context);
  vm.runInContext('lastTick = 0', context);
  vm.runInContext('frameLoop(600000)', context);
  assert.equal(calls.gameStep.length, 0, 'paused frame takes no game step');
  assert.equal(vm.runInContext('lastTick', context), 600000, 'paused frame re-anchors without catch-up');
});

test('negative: removing the swap paused-reset blocks the same actual consumer', () => {
  const real = appSlice('swapSession');
  assert.equal(real.split('paused = false;').length - 1, 1, 'exactly one paused reset in production swap');
  const mutated = real.replace('paused = false;', 'void 0;');
  const { calls, context, sandbox, newSession } = makeFrameSandbox({
    swapSource: mutated.replace('function swapSession', 'function swapSessionMutated'),
  });
  sandbox.__newSession = newSession;
  vm.runInContext('swapSessionMutated(__newSession, {})', context);
  assert.equal(vm.runInContext('paused', context), true, 'without the reset the old pause leaks');
  assert.equal(vm.runInContext('session.id', context), 'new-fresh-session', 'replacement still ran (only reset excised)');
  vm.runInContext('frameLoop(600000)', context);
  assert.equal(calls.gameStep.length, 0, 'leaked pause blocks the same actual frameLoop consumer');
});

// --- Busy chain: actual VM returnToMenu inside actual menuFromGame→runAction ---

function makeMenuChain({ busy, returnToMenuBody = vmReturnToMenu.body }) {
  const calls = { backToTitle: 0, closeSilent: 0, notify: [], syncChrome: 0, pauseBoundary: 0 };
  const liveSession = {
    id: 'live-opening-session',
    error: null,
    // Match the real constructor's Pack1 identity and idle loader state.
    // Missing gamePack would throw before the guards this fixture tests.
    gamePack: { id: 1 },
    pendingLoader: null,
    game: { cursorVisible: false },
    // wait=null with a queued ACTIVE event isolates the FIRST busy guard
    // (the second cannot-leave-wait guard cannot fire on wait=null).
    wait: null,
    funcQueue: busy ? [{ pc: 0, instructions: [0] }] : [],
    pendingRequest: null,
    mapId: 105,
    effects: [],
    snapshot() { return { mapId: this.mapId, wait: this.wait }; },
  };
  const sandbox = {
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    MENU_ACTION_ALLOW: new Set(['menu']),
    GAME_PACK: { id: 1 },
    pack1InputLive: () => true,
    pendingNativeTitleReturn: null,
    screen: 'game',
    session: liveSession,
    halt: null,
    paused: false,
    appHidden: false,
    mg: null,
    minimapController: { isOpen: () => false },
    nativeMenu: { isOpen: () => false, snapshot: () => ({ epoch: 1, rev: 1 }) },
    quickSaveState: null,
    paintOwner: { busy: () => false },
    pendingActions: [],
    request: 11,
    gate: { isCurrent: () => true },
    lastPanelSig: null,
    lastSnap: { mapId: 105, wait: null },
    notify: (t) => { calls.notify.push(String(t)); },
    syncChrome: () => { calls.syncChrome += 1; },
    pauseWithBoundary: () => { calls.pauseBoundary += 1; },
    OpeningHaltError: class OpeningHaltError extends Error {},
    GameHaltError: class GameHaltError extends Error {},
    closeNativeMenuSilent: () => { calls.closeSilent += 1; },
    backToTitle: () => { calls.backToTitle += 1; },
  };
  const context = vm.createContext(sandbox);
  const defs = collectReal(['menuFromGame', 'runAction', 'quickSaveOwnsInput']);
  vm.runInContext(defs, context);
  // Bind the ACTUAL extracted VM methods (never an invented throw mock).
  vm.runInContext(`session.throwIfBlocked = function(${vmThrowIfBlocked.params}){${vmThrowIfBlocked.body}};`, context);
  vm.runInContext(`session.endEventToIdle = function(${vmEndEventToIdle.params}){${vmEndEventToIdle.body}};`, context);
  vm.runInContext(`session.returnToMenu = function(${vmReturnToMenu.params}){${returnToMenuBody}};`, context);
  return { calls, context, liveSession };
}

test('actual busy chain refuses: real guard keeps title count 0, session intact', () => {
  const { calls, context } = makeMenuChain({ busy: true });
  vm.runInContext('menuFromGame()', context);
  assert.equal(vm.runInContext('screen', context), 'game', 'busy refusal stays in game');
  assert.equal(vm.runInContext('session.id', context), 'live-opening-session', 'busy session never replaced');
  assert.equal(vm.runInContext('session.mapId', context), 105, 'busy room never torn down to menu');
  assert.equal(vm.runInContext('session.effects.length', context), 0, 'no menu effect committed while busy');
  assert.equal(calls.backToTitle, 0, 'real guard keeps the title count at 0');
  assert.ok(
    calls.notify.some((t) => /returnToMenu: event busy/.test(t)),
    `must reach the queued-event guard, not fail on an incomplete fixture (got ${JSON.stringify(calls.notify)})`,
  );
});

test('control: idle chain reaches backToTitle exactly once through the same bodies', () => {
  const { calls, context } = makeMenuChain({ busy: false });
  vm.runInContext('menuFromGame()', context);
  assert.deepEqual(calls.notify, [], 'the idle fixture must not cause a swallowed runtime failure');
  assert.equal(calls.backToTitle, 1, 'idle menu return reaches the title exactly once');
  assert.equal(vm.runInContext('session.mapId', context), null, 'idle teardown actually ran');
});

test('negative: excising only the first busy throw lets the same chain reach teardown', () => {
  const firstThrow = 'throw new Error(`returnToMenu: event busy (wait=${this.wait}, queued=${this.funcQueue.length})`);';
  assert.ok(vmReturnToMenu.body.includes(firstThrow), 'negative targets the exact first guard line');
  const mutated = vmReturnToMenu.body.replace(firstThrow, 'void 0;');
  assert.ok(!mutated.includes('event busy (wait='), 'first busy throw excised in-memory only');
  assert.ok(mutated.includes('cannot leave wait'), 'second wait guard intact (not a teardown claim)');
  const { calls, context } = makeMenuChain({ busy: true, returnToMenuBody: mutated });
  vm.runInContext('menuFromGame()', context);
  assert.deepEqual(calls.notify, [], 'removing the event throw must not expose an unrelated fixture failure');
  assert.equal(calls.backToTitle, 1, 'unguarded busy chain loses refusal and reaches teardown exactly once');
  assert.equal(vm.runInContext('session.mapId', context), null, 'teardown actually ran without the guard');
});
