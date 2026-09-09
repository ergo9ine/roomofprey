// Extract actual app functions; unit paint adapters record scheduling only.
// Full RGB565 parity is independently checked by the saved native GO2 replay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { installHostInputState } from './helpers/host-input-source.js';
import { parse } from 'acorn';
import { GameSession } from '../src/game/vm.js';
import { createNativeCredits } from '../src/ui/native-credits.js';
import { creditsPlan } from '../src/render/native-credits.js';
import { loadLinkedText, getLinkedText } from '../src/resources/linked-text.js';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const linkedText = loadLinkedText(JSON.parse(readFileSync(new URL('../public/assets/linked-text.json', import.meta.url), 'utf8')));
function attach(c, names) {
  vm.createContext(c);
  installHostInputState(c);
  for (const name of names) {
    const node = ast.body.map(n => n.type === 'ExportNamedDeclaration' ? n.declaration : n)
      .find(n => n?.type === 'FunctionDeclaration' && n.id.name === name);
    assert.ok(node, name);
    vm.runInContext(source.slice(node.start, node.end), c);
  }
  return c;
}
const noop = () => {};
const boundary = phase => ({ type: 'frameBoundary', owner: 'loader', phase,
  kind: 10, reason: 'gameover-credits', originMapId: null });

function resumeFixture(pack = 1) {
  const calls = [];
  let effects = [boundary('retired')];
  const snap = { mapId: null, wait: 'loader', pendingLoader: { kind: 10, reason: 'gameover-credits', originMapId: null } };
  const session = { gamePack: { id: pack }, snapshot: () => snap,
    drainEffects: () => { const value = effects; effects = []; return value; } };
  const c = attach({ session, lastSnap: null, request: 1, gameFrame: 149,
    pageIndex: 4, revealShown: 12, lastDialogueKey: 'held', lastPanelSig: 'held',
    gate: { isCurrent: token => token === 1 }, portraits: { reset: () => calls.push('portrait') },
    syncChrome: () => calls.push('chrome'), syncPlacedBank: () => calls.push('placed'),
    trackKeyFor: () => 'bgm:7', ensureTrack: () => calls.push('music'),
    dialogueKeyOf: () => null, renderGame: () => calls.push('paint'),
    paintOwner: { busy: () => false }, pauseWithBoundary: error => { throw error; },
  }, ['processEffects', 'consumeEntryEffects', 'afterCoreResume']);
  return { c, calls };
}

test('GO2 reservation preserves phase149, held surface and nonterminal presentation state', () => {
  const { c, calls } = resumeFixture();
  c.afterCoreResume();
  assert.equal(c.lastSnap.wait, 'loader');
  assert.equal(c.lastSnap.pendingLoader.kind, 10);
  assert.equal(c.gameFrame, 149); assert.equal(c.pageIndex, 4); assert.equal(c.revealShown, 12);
  assert.equal(c.lastDialogueKey, 'held'); assert.deepEqual(calls, ['chrome']);
  assert.deepEqual(c.session.drainEffects(), []);
  c.processEffects([boundary('initialized')], 1);
  assert.equal(c.gameFrame, 149, 'loader10 initialization does not call initTextBox');
  assert.deepEqual(calls, ['chrome']);
});

test('other-pack post-core refresh still resets its phase and refreshes normal owners', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const { c, calls } = resumeFixture(pack); c.afterCoreResume();
    assert.equal(c.gameFrame, 0); assert.equal(c.pageIndex, 0); assert.equal(c.revealShown, 0);
    assert.deepEqual(calls, ['portrait', 'placed', 'music', 'chrome', 'paint']);
  }
});

function creditsFixture({ pack = 1, activeLoader = false } = {}) {
  const rows = [], errors = [], storage = [], music = [], ticks = [], retries = [];
  const session = new GameSession({ mapsJson: { maps: [] }, spritesJson: { sprites: [] }, imageDimensions: {} });
  session.fireYieldAction({ op: 18, id: 2 }); session.drainEffects(); session.resolveGameOver();
  if (!activeLoader && session.wait === 'loader') session.tick();
  const tick = session.tick.bind(session);
  session.tick = (...args) => { ticks.push(c.now); return tick(...args); };
  const c = attach({ session, lastSnap: session.snapshot(), request: 1, screen: 'game', appHidden: false,
    paused: false, halt: false, gameFrame: 149, gameTickMs: 55, lastTick: 108195,
    lastPlaytimeTick: 108195, lastMenuTick: 108195, playtimeMs: 1234, now: 108195,
    pendingNativeTitleReturn: null, terminalGo: null, terminalCredits: null, terminalOccurrence: 0,
    terminalSessionToken: 0, terminalSessionRef: null, terminalInternalCompleting: false,
    GAME_PACK: { id: pack }, nativePack1: pack === 1, Date: { now: () => c.now },
    // Approved ROP1-B66 (S18-02): the pack-1 frame pump samples gameTouchClock.
    gameTouchClock: () => c.now, INSPECT: false, gate: { isCurrent: token => token === 1 },
    renderer: { font: { drawGlyph() {} } }, linkedText, getLinkedText, createNativeCredits, creditsPlan,
    paintCreditsPlan: noop, createTerminalReceipt: value => value, pushTerminalReceipt: noop,
    stageAndCommitTerminalPlan: (_renderer, _assets, plan, _paint, current) => {
      assert.equal(current(), true); rows.push({ frame: c.gameFrame, revision: plan.revision }); return c.paintResult;
    }, paintResult: 'painted',
    localStorage: {}, recordHappyEndClear: (_store, ms) => storage.push(ms), ensureTrack: name => music.push(name),
    requestAnimationFrame: noop, processNativeTitleReturn: () => false,
    syncChrome: noop, notify: message => errors.push(message),
    menuFromGame: () => { throw new Error('Unexpected credits completion'); },
    portraits: { reset: () => { throw new Error('Unexpected textbox reset'); } },
    pageIndex: 4, revealShown: 12, lastDialogueKey: 'held', lastPanelSig: 'held',
    pauseWithBoundary: error => { throw error; }, reportError: error => { throw error; },
  }, ['createPaintOwner', 'terminalNoteSessionRef', 'destroyTerminalGo', 'destroyTerminalCredits',
    'ensureCreditsOwner', 'stepCreditsOwner', 'retryCreditsOwner', 'drainCreditsCompletion',
    'nextTickAnchor', 'processEffects', 'consumeEntryEffects', 'frameLoop']);
  c.paintOwner = c.createPaintOwner();
  // Non-Pack1 counter policy is a host unit isolation, not native evidence.
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  if (!activeLoader) {
    session.drainEffects();
    const owner = c.ensureCreditsOwner(); assert.ok(owner?.ready);
    owner.lastTick = 108195;
  }
  return { c, session, rows, errors, storage, music, ticks, retries,
    frame(now) { c.now = now; c.frameLoop(now); } };
}

test('actual VM loader10 waits55ms, first credits is phase150, duplicate RAF does not step, next is151', () => {
  const h = creditsFixture({ activeLoader: true }), { c, session } = h;
  assert.equal(session.wait, 'loader'); assert.equal(session.pendingLoader.kind, 10);
  h.frame(108240); // timerLoop0x69220: equality at deadline-10 still waits.
  assert.equal(session.wait, 'loader'); assert.equal(c.gameFrame, 149);
  assert.equal(h.ticks.length, 0); assert.equal(h.storage.length, 0); assert.equal(h.rows.length, 0);
  h.frame(108250);
  assert.equal(session.wait, 'credits'); assert.equal(session.pendingLoader, null);
  assert.equal(c.gameFrame, 150); assert.equal(c.terminalCredits.controller.state.counter, 1);
  assert.equal(h.ticks.length, 1); assert.equal(h.storage.length, 0); assert.equal(h.rows.length, 1);
  h.frame(108250);
  assert.equal(c.gameFrame, 150); assert.equal(h.ticks.length, 1); assert.equal(h.rows.length, 1);
  h.frame(108305);
  assert.equal(c.gameFrame, 151); assert.equal(c.terminalCredits.controller.state.counter, 2);
  assert.equal(h.ticks.length, 1); assert.equal(h.storage.length, 0); assert.equal(h.rows.length, 2);
  assert.deepEqual(h.errors, [], 'S06-V04: pack 1 announces nothing on credits start');
});

test('credits effect keeps its status sentence in pack 2 only', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const { c, errors } = creditsFixture({ pack });
    c.processEffects([{ type: 'credits', mapId: 33, gameOverId: 2 }], 1);
    assert.deepEqual(errors, ['엔딩 크레딧을 표시합니다.'], `pack ${pack} still announces credits`);
  }
});

test('busy paint owner defers loader10 without consuming the session or increasing phase', () => {
  const h = creditsFixture({ activeLoader: true });
  h.c.paintOwner.begin(1); h.frame(108250);
  assert.equal(h.session.wait, 'loader'); assert.equal(h.c.gameFrame, 149); assert.equal(h.ticks.length, 0);
  h.c.paintOwner.finish(1); h.frame(108305);
  assert.equal(h.session.wait, 'credits'); assert.equal(h.c.gameFrame, 150); assert.equal(h.ticks.length, 1);
});

test('credits preflight, early RAF and stale session do not count a scheduled MainFrame', () => {
  const { c, rows } = creditsFixture(), owner = c.terminalCredits;
  owner.ready = false; c.stepCreditsOwner(108250); assert.equal(c.gameFrame, 149);
  owner.ready = true; c.stepCreditsOwner(108249); assert.equal(c.gameFrame, 149);
  const live = c.session; c.session = {}; c.stepCreditsOwner(108250); assert.equal(c.gameFrame, 149);
  c.session = live; c.stepCreditsOwner(108250); assert.equal(c.gameFrame, 150); assert.equal(rows.length, 1);
});

test('failed staged paint counts its due tick once; real retained retry never advances controller or phase', () => {
  const { c, rows } = creditsFixture(), owner = c.terminalCredits;
  c.paintResult = 'failed'; c.stepCreditsOwner(108250);
  assert.equal(c.gameFrame, 150); assert.equal(owner.controller.state.counter, 1); assert.equal(owner.failed, true);
  c.paintResult = 'painted'; c.stepCreditsOwner(108305);
  assert.equal(c.gameFrame, 150); assert.equal(owner.controller.state.counter, 1); assert.equal(owner.failed, false);
  assert.equal(rows.length, 2); assert.equal(owner.paintSerial, 1);
  c.stepCreditsOwner(108360);
  assert.equal(c.gameFrame, 151); assert.equal(owner.controller.state.counter, 2); assert.equal(owner.paintSerial, 2);
});

test('credits MainFrame wraps1000 to1001 to0, while other packs keep their previous phase policy', () => {
  const { c } = creditsFixture(); c.gameFrame = 1000;
  c.stepCreditsOwner(108250); assert.equal(c.gameFrame, 1001);
  c.stepCreditsOwner(108305); assert.equal(c.gameFrame, 0);
  for (const pack of [2, 3, 4, 5, 6]) {
    const other = creditsFixture({ pack }); other.c.stepCreditsOwner(108250);
    assert.equal(other.c.gameFrame, 149); assert.equal(other.c.terminalCredits.controller.state.counter, 1);
  }
});

test('exact loader10 owns generic input and session replacement only for the current Pack1 identity', () => {
  function fixture() {
    const session = new GameSession({ mapsJson: { maps: [] }, spritesJson: { sprites: [] }, imageDimensions: {} });
    session.fireYieldAction({ op: 18, id: 2 }); session.resolveGameOver();
    return attach({ session, lastSnap: session.snapshot(), screen: 'game', halt: false,
      terminalGo: null, terminalCredits: null, nativeTitleReturnOwnsInput: () => false,
    }, ['terminalOwnsCanvas', 'hasTypedTerminalPending', 'terminalBlocksSessionReplacement', 'runAction']);
  }
  const c = fixture();
  assert.equal(c.session.wait, 'loader'); assert.equal(c.terminalOwnsCanvas(), false);
  assert.equal(c.hasTypedTerminalPending(), true);
  assert.equal(c.terminalBlocksSessionReplacement(), true);
  let admitted = 0; c.runAction('inspect', () => admitted++); assert.equal(admitted, 0);
  // Read-only snapshot and live pending identity must agree. These explicit
  // corrupt/stale unit fixtures never stand in for the native replay.
  const invalid = [
    x => { x.screen = 'title'; }, x => { x.halt = { message: 'halt' }; },
    x => { x.session.gamePack = { ...x.session.gamePack, id: 2 }; },
    x => { x.session.wait = null; }, x => { x.lastSnap.wait = null; },
    x => { x.session.pendingLoader = null; }, x => { x.lastSnap.pendingLoader = null; },
    x => { x.session.pendingLoader.kind = 7; }, x => { x.lastSnap.pendingLoader.kind = 8; },
    x => { x.session.pendingLoader.reason = 'event-map'; }, x => { x.lastSnap.pendingLoader.reason = 'event-map'; },
    x => { x.session.pendingLoader.gameOverId = 1; }, x => { x.lastSnap.pendingLoader.gameOverId = 3; },
    x => { x.session.pendingLoader.originMapId = 21; }, x => { x.lastSnap.pendingLoader.originMapId = 21; },
    x => { x.lastSnap.mapId = 21; },
  ];
  for (const change of invalid) {
    const other = fixture(); change(other);
    assert.equal(other.hasTypedTerminalPending(), false, change.toString());
    assert.equal(other.terminalBlocksSessionReplacement(), false, change.toString());
  }
});

// Native LoadFrame_Process 0x4d724 -> 0x4d800 -> GameOver_StepLoad 0x3e1b8:
// 0x3e250 mov r0, #7; 0x3e254 bl SM_loadBgSoundClip; 0x3e258 mov r0, #1; 0x3e260 b SM_PlayBg.
// DEX AudioBridge.playMusic prepares and starts the player before returning;
// the first roll frame (y397) appears only after BG07 preparation completes.
test('S16-01 credits preflight and first paint await the BG07 native frame load barrier', async () => {
  let audioResolve;
  const audioPending = new Promise(resolve => { audioResolve = resolve; });
  const h = creditsFixture({ activeLoader: true });
  h.c.nativeFrameLoadBarrier = () => audioPending;
  h.c.awaitNativeFrameLoad = () => audioPending;

  h.frame(108250);
  // Before BG07 audio completes preparation, credits owner is not ready and no frame is painted
  assert.equal(h.c.terminalCredits?.ready, false, 'credits preflight stays pending while audio barrier loads');
  assert.equal(h.rows.length, 0, 'first credits roll frame does not paint before audio is ready');

  // Once audio preparation finishes, preflight settles and commits the first frame (y397)
  audioResolve();
  await h.c.terminalCredits.preflight;
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(h.c.terminalCredits.ready, true);
  assert.equal(h.rows.length, 1);
  assert.equal(h.c.terminalCredits.controller.state.counter, 1);
  assert.equal(h.c.gameFrame, 150);
});

