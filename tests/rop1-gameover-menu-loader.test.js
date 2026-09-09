// GO3 loader5 scheduling regression. Actual VM/controller/app functions with
// doubled I/O/paint adapters; NOT a new APK replay or RGB565 parity claim.
// Native evidence: gameover-host-boundary-master-5e534f8-20261003/native.json,
// SHA15ffb908...: tick156 Render reserves5/holds pixels;157 Process installs
// MenuFrame;157 Render paints animation0/post1 and keeps MainFrame157.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { installHostInputState } from './helpers/host-input-source.js';
import { GameSession } from '../src/game/vm.js';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const noop = () => {};
const plain = value => JSON.parse(JSON.stringify(value));
const settle = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); };
const loader = originMapId => ({ kind: 5, reason: 'gameover-menu', originMapId, gameOverId: 3 });
function sessionFixture(pack = 1) {
  const context = { mapsJson: { maps: [{ id: 109, imageId: 0, musicId: 0,
    conditions: { chunks: [{ id: 0, hex: '' }] }, functions: { chunks: [] }, strings: { entries: [] },
    sprites: [], doors: [], zones: [] }] }, spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 240, h: 206 } } };
  const session = new GameSession(context);
  session.loadMap(109);
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  session.fireYieldAction({ op: 18, id: 3 }); session.drainEffects();
  assert.equal(session.wait, 'gameover');
  return { session, context };
}

test('GO3 final Render reserves5 without changing map, banks/profile, or requesting a menu paint', () => {
  const { session: s } = sessionFixture();
  s.game.itemSlots = [42]; s.game.useData = [42, 0, 0]; s.game.clearCount = 1;
  s.profile.endings = [2, 4, 0]; s.profile.options = [4, 1, 0, 2, 0];
  s.alpha = 91;
  const game = s.game, profile = s.exportProfile(), camera = { ...s.camera };
  const result = s.resolveGameOver();
  assert.equal(result.mapId, 109); assert.equal(result.wait, 'loader');
  assert.deepEqual(result.pendingLoader, loader(109)); assert.equal(result.pendingRequest, null);
  assert.equal(s.game, game); assert.deepEqual(s.game.itemSlots, [42]);
  assert.deepEqual(s.game.useData, [42, 0, 0]); assert.equal(s.game.clearCount, 1);
  assert.deepEqual(s.exportProfile(), profile); assert.deepEqual(s.camera, camera); assert.equal(s.alpha, 91);
  assert.deepEqual(s.drainEffects(), [{ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...loader(109) }]);
  const held = s.serialize();
  s.tickNormal(); s.tickSkipping(); s.didRender(); s.setSkipEvent(true);
  assert.deepEqual(s.serialize(), held); assert.deepEqual(s.drainEffects(), []);
  assert.throws(() => s.resolveGameOver(), /not waiting/);
  assert.throws(() => s.returnToMenu(), /pending loader/);
  s.tick();
  assert.equal(s.mapId, null); assert.equal(s.wait, null); assert.equal(s.pendingLoader, null);
  assert.equal(s.game, game); assert.deepEqual(s.exportProfile(), profile);
  assert.deepEqual(s.game.itemSlots, [42]); assert.deepEqual(s.game.useData, [42, 0, 0]);
  assert.deepEqual(s.drainEffects(), [
    { type: 'frameBoundary', owner: 'loader', phase: 'initialized', ...loader(109),
      destinationRenderOwner: 'main', dialogueReadyAtRenderStart: false },
    { type: 'menu', mapId: null, gameOverId: 3 },
  ]);
  s.tick(); assert.deepEqual(s.drainEffects(), []);
});

test('GO3 loader debug roundtrip and public mapless component keep the same deferred boundary', () => {
  const { session: s, context } = sessionFixture();
  s.resolveGameOver(); s.drainEffects();
  assert.throws(() => s.exportCheckpoint(), /not idle/);
  const saved = s.serialize(), restored = GameSession.deserialize(saved, context);
  assert.deepEqual(restored.serialize(), saved); restored.tick(); assert.equal(restored.mapId, null);
  assert.equal(s.mapId, 109);
  const empty = new GameSession({ mapsJson: { maps: [] }, spritesJson: { sprites: [] } });
  empty.fireYieldAction({ op: 18, id: 3 }); empty.drainEffects(); empty.resolveGameOver();
  assert.deepEqual(empty.pendingLoader, loader(null)); empty.tick(); assert.equal(empty.wait, null);
});

for (const [label, change] of [
  ['wrong kind', p => p.pendingLoader.kind = 10],
  ['wrong reason', p => p.pendingLoader.reason = 'gameover-credits'],
  ['wrong GO', p => p.pendingLoader.gameOverId = 2],
  ['wrong origin', p => p.pendingLoader.originMapId = 0],
  ['extra target', p => p.pendingLoader.targetMapId = 109],
  ['stale pending', p => p.pendingRequest = { type: 'gameover', id: 3 }],
  ['skip', p => p.skipping = true],
]) test(`GO3 loader rejects ${label}`, () => {
  const { session: s, context } = sessionFixture(); s.resolveGameOver();
  const payload = s.serialize(); change(payload);
  assert.throws(() => GameSession.deserialize(payload, context));
});

for (const pack of [2, 3, 4, 5, 6]) test(`pack${pack} GO3 still resolves immediately without a loader`, () => {
  const { session: s } = sessionFixture(pack); s.resolveGameOver();
  assert.equal(s.mapId, null); assert.equal(s.wait, null);
  // S01-07: the shared base snapshot exposes the pack-2 loader slot too (null
  // once the GO3 menu transition is complete); packs 3-6 still omit it.
  if (pack === 2) assert.equal(s.snapshot().pendingLoader, null);
  else assert.equal(Object.hasOwn(s.snapshot(), 'pendingLoader'), false);
  assert.deepEqual(s.drainEffects(), [{ type: 'menu', mapId: null, gameOverId: 3 }]);
});

async function hostFixture() {
  const { session } = sessionFixture();
  session.profile.endings = [2, 4, 0];
  const logs = { game: [], title: [], splash: [], effects: [], releases: [], music: [], errors: [], notices: [], writes: [] };
  let scheduled;
  const c = {
    GAME_PACK: { id: 1 }, Date: { now: () => c.now }, session, lastSnap: session.snapshot(), request: 7, screen: 'game',
    gameFrame: 0, gameTickMs: 55, lastTick: 100000, now: 100000,
    lastPlaytimeTick: 100000, lastMenuTick: 100000, playtimeMs: 1234,
    titleFrame: 0, TITLE_FRAME_COUNT: 41, TITLE_CADENCE_MS: 50, MENU_CADENCE_MS: 50,
    halt: null, paused: false, appHidden: false, mg: null, INSPECT: false,
    pendingNativeTitleReturn: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    pendingNativeTitleDismiss: null, pendingNativeTitleContinue: null,
    pendingActions: [], menuRepaintWanted: null, quickSaveState: null, quickSaveGen: 0,
    terminalGo: null, terminalCredits: null, terminalOccurrence: 0,
    terminalSessionToken: 0, terminalSessionRef: null, terminalInternalCompleting: false,
    nativeMenu: createNativeMenu(), secondary: null, MENU_ACTION_ALLOW: new Set(),
    minimapController: { isOpen: () => false, forceClose: noop },
    terminalReceiptLog: [],
    gate: { issue: () => c.request + 1, isCurrent: token => token === c.request },
    createNativeGameOver, createNativeTitleMenu,
    sprites: new Map([['s/REC0', { parsed: {} }]]),
    renderer: { invalidate: noop, present: noop }, resolveGameOverAssets: async () => ({}),
    // Only drawing/asset I/O is doubled. Scheduling and completion are real.
    gameOverPlan: display => ({ ...display }), paintGameOverPlan: noop,
    stageAndCommitTerminalPlan: (_r, _a, plan, _paint, current) => {
      assert.equal(current(), true);
      logs.game.push({ clock: c.now, frame: c.gameFrame, revision: plan.revision });
      return 'painted';
    },
    createTerminalReceipt: value => value, pushTerminalReceipt: value => c.terminalReceiptLog.push(value),
    retryGameOverOwner: () => { throw new Error('Unexpected retry'); },
    titleMenu: null, titleMount: null, titleMountSig: null, titleLayer: null,
    titlePaintBusy: false, titlePaintWanted: false, rankingOverlay: null, exitOverlay: null,
    titleCheckpoint: null, pendingFreshCommit: null, deletedCheckpointPreview: null,
    retainedNativeUseData: null, lastPanelSig: 'old', lastPlacedMapId: 109,
    lastDialogueKey: 'old', pageIndex: 4, revealShown: 12,
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false,
    titleBtn: {}, startBtn: {}, nextBtn: {}, pauseBtn: {}, liveEl: {},
    catalogs: {}, linkedText: {}, localStorage: { setItem: (...args) => logs.writes.push(args) }, fingerprint: 'fixture',
    chooseTitleCheckpoint: () => null, currentProfileSafe: () => session.exportProfile().endings,
    nativeUseDataForSession: () => [...session.game.useData],
    detachChoiceOwner: () => logs.releases.push('choice'),
    portraits: { reset: () => logs.releases.push('portraits') },
    placedSprites: { reset: () => logs.releases.push('placed') },
    stopTimer: () => logs.releases.push('timer'), destroyMinigame: () => logs.releases.push('minigame'),
    closeSecondary: noop, clearMenuDrafts: noop, ensureNativeMenuLayer: () => null, ensureTitleLayer: () => null,
    syncChrome: noop, syncTitleLayer: noop, refreshTitleMount: noop, syncTitleDestinationMusic: noop,
    hideFrameError: noop, ensureTrack: (...args) => logs.music.push(args),
    resolveTitleArt: () => ({}),
    buildTitleMenuPlan: state => ({ owner: state.owner, revision: state.revision, view: state.view, anim: state.anim, ops: [] }),
    prepareAndPaintMenu: async (_r, _a, plan) => {
      if (c.rejectTitlePaint) throw new Error('title paint rejected');
      logs.title.push({ clock: c.now, frame: c.gameFrame, view: plan.view, anim: plan.anim }); return 'painted';
    },
    drawTitle: async () => logs.splash.push(c.now),
    requestAnimationFrame: fn => { scheduled = fn; return 1; },
    notify: message => logs.notices.push(message),
    reportError: error => logs.errors.push(error),
    pauseWithBoundary: error => { logs.errors.push(error); c.halt = error; },
    quickSaveOwnsInput: () => false, OpeningHaltError: class extends Error {}, GameHaltError: class extends Error {},
    // Fresh Pack1 run: no inherited playtime pause byte or checkpoint receipt.
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 0, pendingCheckpointPlaytimeResume: null,
  };
  vm.createContext(c);
  installHostInputState(c);
  vm.runInContext(extractHostFunctions(source, [
    'createPaintOwner', 'terminalNoteSessionRef', 'destroyTerminalGo', 'destroyTerminalCredits',
    'terminalOwnsCanvas', 'hasTypedTerminalPending', 'ensureGameOverOwner', 'stepGameOverOwner', 'drainGameOverCompletion',
    'confirmGameOver', 'runAction', 'afterCoreResume', 'consumeEntryEffects', 'processEffects',
    'nextTickAnchor', 'gameTouchClock', 'frameLoop', 'renderGame', 'nativeTitleReturnOwnsInput', 'processNativeTitleReturn',
    'backToTitle', 'buildTitleMenu', 'closeTitleMenuSilent', 'closeNativeMenuSilent',
    'requestTitlePaint', 'paintTitleMenuOverlay', 'nativeTitleContinueOwnsInput', 'processNativeTitleContinue',
    'nativeTitleDismissOwnsInput', 'processNativeTitleDismiss',
  ]).source, c);
  c.paintOwner = c.createPaintOwner();
  // Real renderGame admission starts preflight and binds the GO tick anchor.
  await c.renderGame(c.request); await c.terminalGo.preflight;
  assert.equal(c.terminalGo.ready, true); assert.equal(c.terminalGo.lastTick, 100000);
  const tick = session.tick.bind(session);
  session.tick = () => { logs.effects.push({ type: 'Process', clock: c.now }); return tick(); };
  c.requestAnimationFrame(c.frameLoop);
  return { c, session, logs,
    async frame(now, allowError = false) {
      c.now = now; assert.equal(typeof scheduled, 'function');
      const fn = scheduled; scheduled = null; fn(now); await settle();
      if (!allowError) assert.deepEqual(logs.errors, []);
      assert.deepEqual(logs.notices.filter(value => value !== '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.'), []);
    },
  };
}

async function completeGo3(h) {
  for (let step = 1; step <= 155; step++) await h.frame(100000 + step * 55);
  assert.equal(h.c.gameFrame, 155); assert.equal(h.c.terminalGo.controller.state.nativeState, 9);
  assert.equal(h.c.terminalGo.controller.state.counter, 17); assert.equal(h.c.terminalGo.controller.state.alpha, -6);
  const paints = h.logs.game.length; assert.equal(paints, 151);
  await h.frame(108580);
  assert.equal(h.logs.game.length, paints, 'completion Render must not repaint');
  assert.equal(h.c.gameFrame, 156); assert.equal(h.c.screen, 'game'); assert.equal(h.c.session, h.session);
  assert.equal(h.c.terminalGo, null); assert.equal(h.c.lastSnap.wait, 'loader');
  assert.deepEqual(plain(h.c.lastSnap.pendingLoader), loader(109));
  assert.equal(h.c.hasTypedTerminalPending(), true);
  assert.deepEqual(h.logs.effects, []); assert.deepEqual(h.logs.title, []); assert.deepEqual(h.logs.splash, []);
  assert.deepEqual(h.logs.releases, []); assert.deepEqual(h.logs.music, []); assert.deepEqual(h.logs.writes, []);
}

test('actual GO3 completion/drain/frameLoop/backToTitle paints main once on157, never on156', async () => {
  const h = await hostFixture(); await completeGo3(h);
  const { c, session, logs } = h, profile = session.exportProfile();
  const held = session.serialize(); let generic = 0;
  c.runAction('inspect', () => { generic++; });
  await c.renderGame(c.request);
  assert.equal(generic, 0); assert.deepEqual(session.serialize(), held);
  await h.frame(108580); await h.frame(108634);
  assert.equal(c.gameFrame, 156); assert.deepEqual(logs.title, []); assert.deepEqual(logs.effects, []);
  await h.frame(108635);
  assert.equal(c.screen, 'title'); assert.equal(c.session, null); assert.equal(c.gameFrame, 157);
  assert.equal(c.titleMenu.state.view, 'main'); assert.equal(c.titleMenu.state.anim, 1);
  assert.deepEqual(logs.title, [{ clock: 108635, frame: 157, view: 'main', anim: 0 }]);
  assert.deepEqual(logs.effects, [{ type: 'Process', clock: 108635 }]);
  assert.deepEqual(logs.splash, []); assert.deepEqual(logs.writes, []);
  assert.deepEqual(session.exportProfile(), profile); // GO3 retains the running native playtime clock (d05998cf): 157 Processes x 55ms accrue before backToTitle (ROP1-B70/B83).
  assert.equal(c.playtimeMs, 1234 + 157 * 55);
  await h.frame(108635); assert.equal(logs.title.length, 1);
  await h.frame(108690); assert.equal(c.gameFrame, 158); assert.equal(c.titleMenu.state.anim, 2);
  assert.deepEqual(logs.title[1], { clock: 108690, frame: 158, view: 'main', anim: 1 });
});

test('GO3 loader5 pauses on busy/paused/hidden frames and consumes only the live session', async () => {
  const h = await hostFixture(); await completeGo3(h);
  h.c.paintOwner.begin(h.c.request); await h.frame(108635);
  assert.equal(h.c.gameFrame, 156); assert.deepEqual(h.logs.effects, []);
  h.c.paintOwner.finish(h.c.request); h.c.paused = true; await h.frame(108690);
  assert.equal(h.c.gameFrame, 156); h.c.paused = false;
  h.c.appHidden = true; await h.frame(108745);
  assert.equal(h.c.gameFrame, 156); h.c.appHidden = false;
  await h.frame(108799); assert.equal(h.c.gameFrame, 157); assert.equal(h.c.screen, 'title');
  assert.equal(h.logs.title.length, 1); assert.equal(h.logs.effects.length, 1);
});

test('GO3 loader5 invalid payload reports a boundary failure instead of painting a title', async () => {
  const h = await hostFixture(); await completeGo3(h);
  h.session.pendingLoader.gameOverId = 2;
  await h.frame(108635, true);
  assert.equal(h.logs.errors.length, 1); assert.match(h.logs.errors[0].message, /invalid gameover menu loader/);
  assert.equal(h.c.screen, 'game'); assert.deepEqual(h.logs.title, []); assert.deepEqual(h.logs.splash, []);
});

test('missing real backToTitle cannot be swallowed into successful GO3 completion', async () => {
  const h = await hostFixture(); await completeGo3(h);
  vm.runInContext('backToTitle = undefined', h.c);
  await h.frame(108635, true);
  assert.equal(h.logs.errors.length, 1); assert.match(h.logs.errors[0].message, /backToTitle/);
  assert.notEqual(h.c.screen, 'title'); assert.deepEqual(h.logs.title, []);
});

test('ROP1-B67 loader5 title install restores the menu timer period', async () => {
  const h = await hostFixture();
  h.c.renderer.present = noop; // keep the pre-existing fixture gap out of this assertion
  await completeGo3(h);
  assert.equal(h.c.frameLoop.nativeTimer.period, 55, 'room period before the loader5 Process');
  await h.frame(108635);
  assert.equal(h.c.screen, 'title');
  assert.equal(h.c.frameLoop.nativeTimer.period, 50, 'approved MenuFrame entry installs its own rate');
  await h.frame(108684); assert.equal(h.c.gameFrame, 157, 'Approved ROP1-B133 (S21-V01): waits through deadline-1');
  await h.frame(108685); assert.equal(h.c.gameFrame, 158, 'the restored 50ms period owns the next title Process');
});

test('GO3 first menu paint rejection is reported and cannot advance the label sprite', async () => {
  const h = await hostFixture(); await completeGo3(h); h.c.rejectTitlePaint = true;
  await h.frame(108635, true);
  assert.equal(h.logs.errors.length, 1); assert.match(h.logs.errors[0].message, /title paint rejected/);
  assert.equal(h.c.titleMenu.state.anim, 0); assert.deepEqual(h.logs.title, []);
});
