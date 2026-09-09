// Controlled actual-host scheduling regression, not an APK replay or pixel proof.
// Native loader5 evidence: Quit key holds the prior picture; the next Process
// installs MenuFrame and its same Render paints main animation 0 exactly once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { createNativeTitleMenu, isNativeActivatableTarget } from '../src/ui/native-title-menu.js';
import { createNativeMenu, menuQueueEntryValid } from '../src/ui/native-menu.js';
import { createQuitMenu, quitKey } from '../src/ui/native-secondary-menu.js';
import { Renderer } from '../src/render/renderer.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const keydown = ast.body.filter(n => n.type === 'ExpressionStatement'
  && n.expression.type === 'CallExpression' && n.expression.callee.type === 'MemberExpression'
  && n.expression.callee.object.name === 'document' && n.expression.callee.property.name === 'addEventListener'
  && n.expression.arguments[0]?.value === 'keydown');
assert.equal(keydown.length, 1);
const callback = keydown[0].expression.arguments[1];
const noop = () => {};
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

function fixture(pack = 1) {
  let now = 123430, scheduled = null, busy = false;
  const logs = { paints: [], splash: [], releases: [], music: [], writes: [], errors: [], invalidations: 0 };
  const owner = { isLive: () => true };
  const session = { gamePack: { id: pack }, snapshot: () => ({ mapId: 17, wait: null }) };
  const menu = createNativeMenu(); menu.open(4);
  const c = {
    GAME_PACK: { id: pack }, session, request: 7, screen: 'game',
    secondary: { kind: 'quit', phase: 'ingame', owner, leaf: createQuitMenu({ selectedIndex: 3 }) },
    pendingNativeTitleReturn: null, nativeMenu: menu, pendingNativeQuickSave: null, pendingNativeQuitSave: null,
    pendingNativeMenuOpen: null, pendingRoomTimerResume: null, menuRepaintWanted: null,
    pendingActions: [], quickSaveGen: 0, quickSaveState: null, halt: null, paused: false,
    appHidden: false, mg: null, lastSnap: session.snapshot(), gameFrame: 20,
    gameTickMs: 55, lastTick: 123430, lastMenuTick: 123430, lastPlaytimeTick: 123430,
    menuTickCount: 0, MENU_CADENCE_MS: 50, TITLE_CADENCE_MS: 50,
    titleFrame: 0, TITLE_FRAME_COUNT: 41, playtimeMs: 1000,
    timerRun: { running: false, endsAt: 0, remainingMs: 598900, minutes: 10 },
    titleMenu: null, pendingNativeTitleDismiss: null, pendingNativeTitleContinue: null, titleMount: null, titleMountSig: null, titleLayer: null,
    rankingOverlay: null, exitOverlay: null, titlePaintBusy: false, titlePaintWanted: false,
    titleCheckpoint: null, pendingFreshCommit: null, deletedCheckpointPreview: null,
    retainedNativeUseData: null, lastPanelSig: null, lastPlacedMapId: 17,
    lastDialogueKey: null, revealShown: 0, armedUseSlot: null, armedCombineSlot: null,
    transferDraft: null, useCursorArmed: false, INSPECT: false,
    titleBtn: {}, startBtn: {}, nextBtn: {}, pauseBtn: {}, liveEl: {},
    catalogs: {}, linkedText: {}, localStorage: {}, fingerprint: 'fixture',
    Date: { now: () => now },
    gate: { issue: () => c.request + 1, isCurrent: token => token === c.request },
    paintOwner: { busy: () => busy, reset: () => { busy = false; } },
    minimapController: { isOpen: () => false, forceClose: noop },
    renderer: { invalidate: () => { logs.invalidations += 1; }, present: noop }, createNativeTitleMenu, isNativeActivatableTarget, quitKey, menuQueueEntryValid,
    chooseTitleCheckpoint: () => null, currentProfileSafe: () => [],
    nativeUseDataForSession: () => [-1, -1, -1],
    detachChoiceOwner: () => logs.releases.push('choice'),
    portraits: { reset: () => logs.releases.push('portraits') },
    placedSprites: { reset: () => logs.releases.push('placed') },
    stopTimer: () => { logs.releases.push('timer'); c.timerRun = { running: false, endsAt: 0, remainingMs: 0, minutes: 0 }; },
    destroyMinigame: () => logs.releases.push('minigame'),
    closeSecondary: () => { if (c.secondary) logs.releases.push('secondary'); c.secondary = null; },
    clearMenuDrafts: noop, ensureNativeMenuLayer: () => null, ensureTitleLayer: () => null,
    syncChrome: noop, syncTitleLayer: noop, refreshTitleMount: noop,
    hideFrameError: noop, notify: noop, syncTitleDestinationMusic: noop,
    ensureTrack: (track, token) => logs.music.push({ track, token }),
    resolveTitleArt: () => ({}),
    buildTitleMenuPlan: state => ({ owner: state.owner, revision: state.revision,
      view: state.view, anim: state.anim, ops: [] }),
    prepareAndPaintMenu: async (_renderer, _assets, plan) => {
      logs.paints.push({ clock: now, view: plan.view, anim: plan.anim, frame: c.gameFrame });
      return 'painted';
    },
    drawTitle: async () => { logs.splash.push(now); },
    renderGame: async () => { logs.paints.push({ clock: now, view: 'quit', frame: c.gameFrame }); },
    saveGame: () => logs.writes.push(now),
    quitMenuSave: async () => { logs.writes.push(now); },
    requestAnimationFrame: fn => { scheduled = fn; return 1; },
    reportError: error => logs.errors.push(error),
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    revalidateMenuOwnership: noop, advanceOwner: noop, restampState: state => state,
  };
  vm.createContext(c);
  vm.runInContext(extractHostFunctions(source, [
    'secondaryQuitAction', 'nativeTitleReturnOwnsInput', 'processNativeTitleReturn', 'backToTitle', 'frameLoop', 'nextTickAnchor',
    'buildTitleMenu', 'closeTitleMenuSilent', 'closeNativeMenuSilent',
    'dispatchTitleKey', 'handleTitleIntent', 'requestTitlePaint', 'paintTitleMenuOverlay',
    'nativeTitleDismissOwnsInput', 'reserveNativeTitleDismiss', 'processNativeTitleDismiss',
    'nativeTitleContinueOwnsInput', 'reserveNativeTitleContinue', 'processNativeTitleContinue',
    'secondaryKey', 'secondaryKeyCode', 'runSecondaryEffect', 'requestMenuPaint', 'keyActionFor', 'isEditableKeyTarget', 'takeOwnedAction',
  ]).source, c);
  c.auditKeydown = vm.runInContext(`(${source.slice(callback.start, callback.end)})`, c);
  c.requestAnimationFrame(c.frameLoop);
  return { c, session, menu, owner, logs,
    setBusy: value => { busy = value; },
    setTime: value => { now = value; },
    async frame(value) {
      now = value; assert.equal(typeof scheduled, 'function');
      const fn = scheduled; scheduled = null; fn(value); await settle();
      assert.deepEqual(logs.errors, []);
    },
    key(value = 'Enter', code = 'Enter') {
      const event = { key: value, code, target: { tagName: 'BODY' }, repeat: false,
        cancelable: true, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
      c.auditKeydown(event); return event;
    },
  };
}

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function actualComposition(h) {
  const c = h.c, effects = { room: 0, menu: 0, assetStarts: 0 };
  // Actual render/renderScene/invalidate generation logic, with asset and visible
  // drawing boundaries doubled; no pixel/asset fidelity claim in this fixture.
  const renderer = new Renderer({ getContext: () => ({}) });
  renderer.resolveSceneAssets = async () => { effects.assetStarts += 1; return {}; };
  renderer.paintComposedScene = () => { effects.room += 1; return { status: 'painted', geometry: null }; };
  const snapshot = h.menu.snapshot();
  const prepared = { epoch: snapshot.epoch, rev: snapshot.rev, tab: snapshot.tab,
    acquireGen: 0, acquireHead: null, secondary: c.secondary, ops: [], assets: {}, texts: [] };
  Object.assign(c, { renderer, menuAcquireGen: 0, menuAcquireQueue: [], menuPaintIdentity: { seq: 0 },
    stampMenuPaintIdentity: noop, nativeMenuArtAvailable: () => true,
    paintNativeMenu: () => { effects.menu += 1; },
    buildSceneState: () => ({ screen: 'scene', face: null, placedAdvances: [] }),
    preflightMenuComposition: async () => ({ status: 'ready', prepared }),
    pauseWithBoundary: error => { throw error; },
  });
  h.session.hasPendingNativeWaitAck = () => false;
  vm.runInContext(extractHostFunctions(source, [
    'renderGame', 'composeMenuFrame', 'commitMenuComposition', 'createPaintOwner', 'processNativeQuitSaveRender',
    'commitSecondaryRenderPoint',
  ]).source, c);
  c.paintOwner = c.createPaintOwner();
  return { effects, renderer, prepared };
}

test('Pack1 Quit callback reserves loader5 without teardown, save, or any paint', async () => {
  const h = fixture(), secondary = h.c.secondary;
  h.c.secondaryKey('confirm'); await settle();
  assert.ok(h.c.pendingNativeTitleReturn);
  assert.equal(h.c.screen, 'game');
  assert.equal(h.c.session, h.session);
  assert.equal(h.c.secondary, secondary);
  assert.equal(h.c.gameFrame, 20);
  assert.equal(h.logs.invalidations, 1, 'retire old asynchronous draws without releasing resources');
  assert.equal(h.menu.isOpen(), true);
  assert.deepEqual(h.logs.releases, []);
  assert.deepEqual(h.logs.writes, []);
  assert.deepEqual(h.logs.paints, []);
  assert.deepEqual(h.logs.splash, []);
});

test('Pack1 loader5 next Process installs and paints main once, then NewGame preserves its label counter', async () => {
  const h = fixture(); h.c.secondaryKey('confirm');
  await h.frame(123479);
  assert.equal(h.c.screen, 'game');
  assert.deepEqual(h.logs.paints, []);
  await h.frame(123485);
  assert.equal(h.c.pendingNativeTitleReturn, null);
  assert.equal(h.c.screen, 'title');
  assert.equal(h.c.session, null);
  assert.equal(h.c.secondary, null);
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.c.gameFrame, 21);
  assert.equal(h.c.titleMenu.state.view, 'main');
  assert.equal(h.c.titleMenu.state.anim, 1);
  assert.deepEqual(h.logs.paints, [{ clock: 123485, view: 'main', anim: 0, frame: 21 }]);
  assert.deepEqual(h.logs.splash, []);
  assert.deepEqual(h.logs.writes, []);
  h.c.dispatchTitleKey('ok'); await settle();
  assert.equal(h.c.titleMenu.state.view, 'new');
  assert.equal(h.c.titleMenu.state.anim, 1);
  assert.equal(h.logs.paints.length, 1);
  await h.frame(123540);
  assert.equal(h.c.titleMenu.state.anim, 2);
  assert.deepEqual(h.logs.paints.map(p => [p.view, p.anim]), [['main', 0], ['new', 1]]);
});

test('Pack1 loader5 consumes later raw keys without replacing or dispatching the reserved owner', async () => {
  const h = fixture(); h.c.secondaryKey('confirm');
  const pending = h.c.pendingNativeTitleReturn, leaf = h.c.secondary.leaf;
  for (const [key, code] of [['Enter', 'Enter'], ['0', 'Digit0'], ['Escape', 'Escape']]) h.key(key, code);
  assert.equal(h.c.pendingNativeTitleReturn, pending);
  assert.equal(h.c.secondary.leaf, leaf);
  assert.equal(h.c.gameFrame, 20);
  assert.deepEqual(h.logs.paints, []);
  assert.deepEqual(h.logs.writes, []);
  await h.frame(123485);
  assert.equal(h.logs.paints.length, 1);
});

test('Pack1 loader5 rejects previously valid menu and ordinary paint-drain actions', () => {
  const h = fixture(), menu = h.menu.snapshot();
  const menuEntry = { menuOwned: true, session: h.session, epoch: menu.epoch, rev: menu.rev };
  const ordinaryEntry = { menuOwned: false };
  assert.equal(h.c.takeOwnedAction(menuEntry), menuEntry);
  assert.equal(h.c.takeOwnedAction(ordinaryEntry), ordinaryEntry);
  h.c.secondaryKey('confirm');
  assert.ok(h.c.pendingNativeTitleReturn);
  assert.equal(h.c.takeOwnedAction(menuEntry), null);
  assert.equal(h.c.takeOwnedAction(ordinaryEntry), null);
  assert.deepEqual(h.logs.paints, []);
  assert.deepEqual(h.logs.writes, []);
});

test('Pack1 loader5 blocks an actual menu composition released from pending preflight', async () => {
  const h = fixture(), { effects } = actualComposition(h), pending = deferred();
  h.c.preflightMenuComposition = () => pending.promise;
  const draw = h.c.renderGame(h.c.request, null, true);
  assert.equal(h.c.paintOwner.busy(), true);
  h.c.secondaryQuitAction(3);
  pending.resolve({ status: 'ready', prepared: {} });
  await draw;
  assert.equal(h.c.nativeTitleReturnOwnsInput(), true);
  assert.deepEqual(effects, { room: 0, menu: 0, assetStarts: 0 });
  assert.equal(h.c.menuPaintIdentity.seq, 0);
  assert.equal(h.c.paintOwner.busy(), false);
});

test('Pack1 loader5 invalidates an actual Renderer scene waiting for assets', async () => {
  const h = fixture(), { effects, renderer } = actualComposition(h), pending = deferred(), entered = deferred();
  renderer.resolveSceneAssets = () => { effects.assetStarts += 1; entered.resolve(); return pending.promise; };
  const draw = h.c.renderGame(h.c.request, null, true);
  await entered.promise;
  const generation = renderer.generation;
  h.c.secondaryQuitAction(3);
  assert.equal(renderer.generation, generation + 1, 'actual callback calls actual Renderer.invalidate');
  pending.resolve({});
  await draw;
  assert.equal(h.c.nativeTitleReturnOwnsInput(), true);
  assert.deepEqual(effects, { room: 0, menu: 0, assetStarts: 1 });
  assert.equal(h.c.menuPaintIdentity.seq, 0);
  assert.equal(h.c.paintOwner.busy(), false);
});

test('Pack1 loader5 rejects a previously valid direct menu commit without a receipt', () => {
  const h = fixture(), { effects, prepared } = actualComposition(h);
  assert.equal(h.c.commitMenuComposition(prepared, h.c.request), 'painted');
  assert.equal(effects.menu, 1);
  assert.equal(h.c.menuPaintIdentity.seq, 1);
  h.c.secondaryQuitAction(3);
  assert.equal(h.c.commitMenuComposition(prepared, h.c.request), 'stale');
  assert.equal(effects.menu, 1);
  assert.equal(h.c.menuPaintIdentity.seq, 1);
});

for (const [kind, replace] of [
  ['request', h => { h.c.request += 1; }],
  ['session', h => { h.c.session = { ...h.session }; }],
  ['secondary owner', h => { h.c.secondary = { ...h.c.secondary, owner: { isLive: () => true } }; }],
]) test(`Pack1 loader5 cannot retire a replacement ${kind}`, async () => {
  const h = fixture(); h.c.secondaryKey('confirm'); replace(h);
  const session = h.c.session, secondary = h.c.secondary;
  await h.frame(123485);
  assert.equal(h.c.pendingNativeTitleReturn, null);
  assert.equal(h.c.screen, 'game');
  assert.equal(h.c.session, session);
  assert.equal(h.c.secondary, secondary);
  assert.deepEqual(h.logs.releases, []);
  assert.equal(h.logs.paints.filter(p => p.view !== 'quit').length, 0, 'replacement may paint its own menu, never stale title');
  assert.deepEqual(h.logs.splash, []);
});

test('other packs retain immediate Quit-to-title ownership instead of reserving loader5', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture(pack); h.c.secondaryQuitAction(3); await settle();
    assert.equal(h.c.pendingNativeTitleReturn, null);
    assert.equal(h.c.screen, 'title');
    assert.equal(h.c.session, null);
    assert.equal(h.c.titleMenu.state.view, 'main');
    assert.equal(h.logs.splash.length, 1);
    assert.deepEqual(h.logs.writes, []);
    assert.deepEqual(h.logs.errors, []);
  }
});
