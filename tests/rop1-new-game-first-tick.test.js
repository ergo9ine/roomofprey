// Controlled fresh-loader host/VM regression, not full native title navigation
// or pixel parity. The title input reserves loader6; its next Process owns
// initialization and the same Render's first EventMgr service (frame 0).
// Entry, RAF scheduling, gameStep and VM are actual product functions. Only
// DOM/audio/paint boundaries are explicit doubles; no scheduler is recreated.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { trackNativeNotebookColor } from '../src/game/native-notebook-color.js';
import { createProfile } from '../src/game/profile.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { extractRoomHost, loadRoomModules, makeRoomHost } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const modules = await loadRoomModules(root);
const noop = () => {};
const WALL_EPOCH = 1_791_000_000_000;

function fixture(pack = 1) {
  const { ctx: c } = makeRoomHost(extractRoomHost(source), modules, 240, 206);
  const map = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '0e14' }] },
    strings: { entries: [] } };
  let monotonic = 100000, generation = 1, raf;
  const logs = { constructions: [], ticks: [], paints: [], notices: [], errors: [] };
  const profile = createProfile();
  const control = { busy: false, terminal: false, profileInvalidatesRequest: false };
  class ObservedSession extends GameSession {
    constructor(options) { super(options); logs.constructions.push(this); }
    tick() { logs.ticks.push({ now: monotonic, request: c.request }); return super.tick(); }
  }
  Object.assign(c, {
    GameSession: ObservedSession, trackNativeNotebookColor, GAME_PACK: { id: pack }, session: null, screen: 'title',
    maps: new Map([[105, map]]), mapsJsonRaw: { maps: [map] }, spritesJsonRaw: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } }, characterData: null,
    nativeUseDataForSession: () => undefined,
    currentProfile: () => { if (control.profileInvalidatesRequest) generation += 1; return profile; },
    request: 1, gate: { issue: () => ++generation, isCurrent: token => token === generation },
    Date: { now: () => WALL_EPOCH + monotonic }, performance: { now: () => monotonic },
    gameTickMs: 55, lastTick: 100000, lastPlaytimeTick: 0, lastMenuTick: 0, lastQuickRetry: 0,
    gameFrame: 12, playtimeMs: 100, appHidden: false, halt: null, paused: false, mg: null,
    quickSaveGen: 0, quickSaveState: null, pendingNativeQuickSave: null, pendingNativeTitleReturn: null,
    pendingNativeMenuOpen: null, pendingRoomTimerResume: null, miniLoaderOwner: null, secondary: null,
    terminalOccurrence: 0, lastSnap: null, pendingActions: [], menuRepaintWanted: null, pendingFreshCommit: null,
    terminalBlocksSessionReplacement: () => control.terminal,
    minimapController: { forceClose: noop, isOpen: () => false },
    nativeMenu: { isOpen: () => false },
    paintOwner: { busy: () => control.busy },
    requestAnimationFrame: callback => { raf = callback; return 1; },
    detachChoiceOwner: noop, hideFrameError: noop, destroyMinigame: noop,
    closeNativeMenuSilent: noop, closeTitleMenuSilent: noop,
    destroyTerminalPresentations: noop, closeRankingOverlay: noop, closeExitOverlay: noop,
    placedSprites: { reset: noop },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    syncChrome: noop, notify: value => logs.notices.push(value),
    pauseWithBoundary: error => { logs.errors.push(error); c.halt = error; },
    reportError: error => { throw error; },
    renderGame: async (token, receipt, scheduled) => {
      logs.paints.push({ now: monotonic, token, scheduled, frame: c.gameFrame, delay: c.session.delayTicks });
    },
  });
  vm.runInContext(extractHostFunctions(source, [
    'enterGame', 'commitPendingFreshCommit', 'frameLoop', 'advanceInput', 'gameTouchClock', 'nextTickAnchor', 'stopTimer',
    'tickTimer', 'timerRemainingMs', 'shouldResumeTimer', 'resumeTimer',
    'pendingQuickSaveIsCurrent', 'processNativeTitleReturn', 'nativeTitleReturnOwnsInput',
  ]).source, c);
  c.requestAnimationFrame(c.frameLoop);
  return { c, logs, control,
    enter: () => c.enterGame(),
    async frame(now) {
      monotonic = now;
      assert.equal(typeof raf, 'function');
      const callback = raf; raf = null; callback(now);
      for (let i = 0; i < 8; i += 1) await Promise.resolve();
    },
  };
}

function stageFreshReplacement(h) {
  const c = h.c;
  const staged = new c.GameSession({ mapsJson: c.mapsJsonRaw, spritesJson: c.spritesJsonRaw,
    imageDimensions: c.imageDimensions, profile: c.currentProfile(), characterData: c.characterData,
    gamePack: c.GAME_PACK, nativeUseData: c.nativeUseDataForSession() });
  // Match titleFreshFlow's validated but unpublished staging contract.
  staged.startNewGame({ route: 0 });
  c.pendingFreshCommit = { stagedSession: staged };
  return staged;
}

// NewGameSub_KeyPressed 0x5a238..0x5a270 installs loader6 without rearming;
// LoadFrame_Finalize 0x4d690..0x4d694 selects the game rate only AFTER loading.
for (const period of [55, 166]) test(`S07-06: fresh loader retains pending menu deadline before game period${period}`, async () => {
  const h = fixture(); h.c.lastTick = 99970; h.c.gameTickMs = period;
  await h.enter();
  assert.equal(h.c.lastTick, 99970);
  // Approved ROP1-B133 (S21-V01): inherited menu deadline is 99970 + 50 = 100020; waits through 100019 and admits at 100020.
  await h.frame(100019); assert.deepEqual(h.logs.ticks, []);
  await h.frame(100020); assert.equal(h.logs.ticks.length, 1);
  assert.equal(h.c.session.pendingLoader, null);
  // Approved ROP1-B111 (S18-02): non-20 fps game periods (55, 166) wait until deadline (100020 + period).
  await h.frame(100020 + period - 1); assert.equal(h.logs.ticks.length, 1);
  await h.frame(100020 + period); assert.equal(h.logs.ticks.length, 2);
});

test('Pack1 fresh loader anchors in the monotonic frame clock; first Process initializes frame 0, then frame 1', async () => {
  const h = fixture(); await h.enter();
  assert.deepEqual(h.logs.errors, []);
  assert.equal(h.c.screen, 'game');
  assert.equal(h.logs.constructions.length, 1);
  assert.equal(h.c.session.mapId, null);
  assert.equal(h.c.session.wait, 'loader');
  assert.equal(h.c.session.pendingLoader.kind, 6);
  assert.equal(h.c.session.delayTicks, 0);
  assert.equal(h.c.lastTick, 100000);
  // Approved ROP1-B66 (S18-02): the pack-1 reservation is monotonic, not the
  // wall-clock epoch Date.now() reports.
  assert.notEqual(h.c.lastTick, h.c.Date.now(), 'frame reservations use the single monotonic clock');
  assert.equal(h.c.gameFrame, 12, 'input callback must retain the previous MainFrame phase until loader initialization');
  assert.deepEqual(h.logs.ticks, []);
  assert.deepEqual(h.logs.paints, [], 'entry itself must not synthesize an initial game paint');
  await h.frame(100055);
  assert.deepEqual(h.logs.errors, []);
  assert.deepEqual(h.logs.ticks, [{ now: 100055, request: 2 }]);
  assert.equal(h.c.lastTick, 100055);
  assert.equal(h.c.session.delayTicks, 19);
  assert.equal(h.c.session.mapId, 105);
  assert.equal(h.c.session.pendingLoader, null);
  assert.deepEqual(h.logs.paints, [{ now: 100055, token: 2, scheduled: true, frame: 0, delay: 19 }]);
  await h.frame(100110);
  assert.equal(h.logs.ticks.length, 2);
  assert.equal(h.c.session.delayTicks, 18);
  assert.equal(h.c.gameFrame, 1);
  assert.deepEqual(h.logs.paints.at(-1), { now: 100110, token: 2, scheduled: true, frame: 1, delay: 18 });
});

test('Pack1 early RAFs preserve the pending 50 ms menu tick', async () => {
  const h = fixture(); await h.enter();
  for (const now of [100000, 100016, 100032, 100040]) await h.frame(now);
  assert.equal(h.c.lastTick, 100000);
  assert.equal(h.c.session.wait, 'loader');
  assert.equal(h.c.session.delayTicks, 0);
  assert.equal(h.c.gameFrame, 12);
  assert.deepEqual(h.logs.ticks, []);
  assert.deepEqual(h.logs.paints, []);
  await h.frame(100050);
  assert.equal(h.logs.ticks.length, 1);
  assert.equal(h.logs.paints.length, 1);
  assert.equal(h.c.gameFrame, 0);
});

test('loader-time OK/skip/render impulses cannot service the new event or queue a later acknowledgement', async () => {
  const h = fixture(); await h.enter();
  const held = h.c.session.serialize();
  for (const busy of [false, true]) {
    h.control.busy = busy;
    h.c.advanceInput();
    h.c.session.cutDelay();
    h.c.session.setSkipEvent(true);
    h.c.session.didRender();
    assert.deepEqual(h.c.session.serialize(), held);
    assert.equal(h.c.pendingActions.length, 0);
    assert.deepEqual(h.logs.ticks, []);
    assert.deepEqual(h.logs.paints, []);
  }
  h.control.busy = false; await h.frame(100055);
  assert.equal(h.c.session.delayTicks, 19, 'pre-load OK cannot cut the destination delay');
  assert.equal(h.c.gameFrame, 0);
});

test('Pack2 retains its existing first-RAF anchor initialization', async () => {
  const h = fixture(2); await h.enter();
  assert.deepEqual(h.logs.errors, []);
  assert.equal(h.c.lastTick, 0);
  assert.equal(h.c.gameFrame, 0);
  assert.equal(h.c.session.mapId, 105);
  assert.equal(h.c.session.wait, 'delay');
  await h.frame(100055);
  assert.equal(h.c.lastTick, 100055);
  assert.equal(h.c.session.delayTicks, 20);
  assert.equal(h.c.session.wait, 'delay');
  assert.equal(h.c.gameFrame, 0);
  assert.deepEqual(h.logs.ticks, []);
  assert.deepEqual(h.logs.paints, []);
  await h.frame(100109); assert.equal(h.logs.ticks.length, 0);
  await h.frame(100110);
  assert.equal(h.logs.ticks.length, 1);
  assert.equal(h.logs.paints.length, 1);
  assert.equal(h.c.gameFrame, 1);
});

test('busy paint preserves the first due tick until the existing owner releases', async () => {
  const h = fixture(); await h.enter(); h.control.busy = true;
  await h.frame(100055); await h.frame(100070);
  assert.equal(h.c.lastTick, 100000, 'busy paint cannot spend the scheduled first tick');
  assert.equal(h.c.session.delayTicks, 0);
  assert.equal(h.c.session.wait, 'loader');
  assert.equal(h.c.gameFrame, 12);
  assert.deepEqual(h.logs.ticks, []);
  h.control.busy = false; await h.frame(100070);
  assert.equal(h.c.lastTick, 100070, 'the loaded game rate starts at the actual Process callback');
  assert.equal(h.logs.ticks.length, 1);
  assert.equal(h.logs.paints.length, 1);
  assert.equal(h.c.gameFrame, 0);
});

test('fresh Process starts playtime at initialization, excluding early RAF time in the loader', async () => {
  const h = fixture(); await h.enter();
  await h.frame(100000); await h.frame(100016); await h.frame(100040); await h.frame(100050);
  assert.equal(h.c.playtimeMs, 0);
  // Approved ROP1-B70 / ROP1-B83: playtime samples the monotonic clock, not the wall epoch.
  assert.equal(h.c.lastPlaytimeTick, 100050);
  await h.frame(100105);
  assert.equal(h.c.playtimeMs, 55);
});

test('a late first RAF services one tick only, without an entry catch-up burst', async () => {
  const h = fixture(); await h.enter(); await h.frame(100550);
  assert.equal(h.logs.ticks.length, 1);
  assert.equal(h.logs.paints.length, 1);
  assert.equal(h.c.session.delayTicks, 19);
  assert.equal(h.c.gameFrame, 0);
  assert.equal(h.c.lastTick, 100550, 'Finalize installs the game rate inside the actual loader callback');
  await h.frame(100595); assert.equal(h.logs.ticks.length, 1);
  await h.frame(100605); assert.equal(h.logs.ticks.length, 2);
  assert.equal(h.c.gameFrame, 1);
});

for (const [name, block] of [
  ['resources still loading', h => { h.c.manifest = null; }],
  ['splash owner', h => { h.c.screen = 'splash'; }],
  ['terminal replacement guard', h => { h.control.terminal = true; }],
]) test(`blocked entry (${name}) does not create a session or reset the prior anchor`, async () => {
  const h = fixture(); block(h); const screen = h.c.screen;
  await h.enter();
  assert.equal(h.c.screen, screen);
  assert.equal(h.c.request, 1);
  assert.equal(h.c.lastTick, 100000);
  assert.equal(h.c.session, null);
  assert.deepEqual(h.logs.constructions, []);
  assert.deepEqual(h.logs.ticks, []);
  assert.deepEqual(h.logs.paints, []);
});

test('failed fresh-loader initialization is reported by its first Process without publishing a game paint', async () => {
  const h = fixture(); h.c.mapsJsonRaw = { maps: [] }; await h.enter();
  assert.equal(h.logs.constructions.length, 1);
  assert.deepEqual(h.logs.errors, []);
  assert.equal(h.c.lastTick, 100000);
  assert.equal(h.c.session.wait, 'loader');
  assert.deepEqual(h.logs.ticks, []);
  await h.frame(100055);
  assert.equal(h.logs.errors.length, 1);
  assert.ok(h.c.halt);
  assert.equal(h.logs.ticks.length, 1);
  assert.deepEqual(h.logs.paints, []);
  await h.frame(100110);
  assert.equal(h.logs.ticks.length, 1, 'failed loader cannot execute again through the halted host');
});

test('superseded entry cannot publish a first-tick anchor for the retired request', async () => {
  const h = fixture(); h.control.profileInvalidatesRequest = true; await h.enter();
  assert.equal(h.logs.constructions.length, 1);
  assert.deepEqual(h.logs.errors, []);
  assert.equal(h.c.gate.isCurrent(h.c.request), false);
  assert.equal(h.c.lastTick, 100000);
  assert.deepEqual(h.logs.ticks, []);
  assert.deepEqual(h.logs.paints, []);
});

test('a retired request cannot consume its already reserved fresh loader on the next due RAF', async () => {
  const h = fixture(); await h.enter();
  const held = h.c.session.serialize();
  h.c.gate.issue(); await h.frame(100055);
  assert.deepEqual(h.c.session.serialize(), held);
  assert.equal(h.c.gameFrame, 12);
  assert.deepEqual(h.logs.ticks, []);
  assert.deepEqual(h.logs.paints, []);
});

test('staged fresh ack: Pack1 publishes loader6, then first Process renders frame 0 exactly once', async () => {
  const h = fixture();
  const staged = stageFreshReplacement(h);
  assert.equal(staged.mapId, 105);
  assert.equal(staged.delayTicks, 20);
  assert.equal(h.c.screen, 'title');
  assert.equal(h.c.session, null, 'prepared VM stays unpublished behind the deletion notice');
  h.c.commitPendingFreshCommit();
  assert.deepEqual(h.logs.errors, []);
  assert.equal(h.c.pendingFreshCommit, null);
  assert.equal(h.c.session, staged);
  assert.equal(h.c.screen, 'game');
  assert.equal(h.c.request, 2);
  assert.equal(staged.mapId, null);
  assert.equal(staged.wait, 'loader');
  assert.equal(staged.pendingLoader.kind, 6);
  assert.equal(staged.delayTicks, 0);
  assert.equal(h.c.gameFrame, 12);
  assert.equal(h.c.lastTick, 100000);
  assert.deepEqual(h.logs.ticks, []);
  assert.deepEqual(h.logs.paints, []);
  await h.frame(100040);
  assert.deepEqual(h.logs.ticks, []);
  await h.frame(100050);
  assert.deepEqual(h.logs.errors, []);
  assert.deepEqual(h.logs.ticks, [{ now: 100050, request: 2 }]);
  assert.deepEqual(h.logs.paints, [{ now: 100050, token: 2, scheduled: true, frame: 0, delay: 19 }]);
  assert.equal(staged.mapId, 105);
  assert.equal(staged.pendingLoader, null);
  assert.equal(h.c.playtimeMs, 0);
  await h.frame(100105);
  assert.equal(h.c.gameFrame, 1);
  assert.equal(staged.delayTicks, 18);
});

test('staged fresh ack: absent or duplicate acknowledgement cannot replace or restart the loader', async () => {
  const h = fixture();
  h.c.commitPendingFreshCommit();
  assert.equal(h.c.request, 1);
  assert.equal(h.c.screen, 'title');
  assert.equal(h.c.session, null);
  const staged = stageFreshReplacement(h);
  h.c.commitPendingFreshCommit();
  const reserved = staged.serialize();
  const owner = staged.pendingLoader;
  h.c.commitPendingFreshCommit();
  assert.equal(h.c.request, 2);
  assert.equal(h.c.session, staged);
  assert.equal(staged.pendingLoader, owner);
  assert.deepEqual(staged.serialize(), reserved);
  assert.equal(h.logs.constructions.length, 1);
  assert.equal(h.c.terminalOccurrence, 1);
  await h.frame(100055);
  const initialized = staged.serialize();
  h.c.commitPendingFreshCommit();
  assert.equal(h.c.request, 2);
  assert.deepEqual(staged.serialize(), initialized);
  assert.equal(h.logs.ticks.length, 1);
  assert.equal(h.logs.paints.length, 1);
  await h.frame(100110);
  assert.equal(h.c.gameFrame, 1);
  assert.equal(staged.delayTicks, 18);
});

test('staged fresh ack: Pack2 retains its prepared VM and first-RAF anchor behavior', async () => {
  const h = fixture(2);
  const staged = stageFreshReplacement(h);
  const prepared = staged.serialize();
  h.c.commitPendingFreshCommit();
  assert.deepEqual(h.logs.errors, []);
  assert.equal(h.c.pendingFreshCommit, null);
  assert.equal(h.c.session, staged);
  assert.deepEqual(staged.serialize(), prepared, 'legacy pack ACK does not reinitialize the staged run');
  assert.equal(h.c.gameFrame, 0);
  assert.equal(h.c.lastTick, 0);
  assert.deepEqual(h.logs.ticks, []);
  assert.deepEqual(h.logs.paints, []);
  await h.frame(100055);
  assert.equal(h.c.lastTick, 100055);
  assert.equal(staged.delayTicks, 20);
  assert.deepEqual(h.logs.ticks, []);
  assert.deepEqual(h.logs.paints, []);
  await h.frame(100110);
  assert.deepEqual(h.logs.ticks, [{ now: 100110, request: 2 }]);
  assert.deepEqual(h.logs.paints, [{ now: 100110, token: 2, scheduled: true, frame: 1, delay: 19 }]);
});
