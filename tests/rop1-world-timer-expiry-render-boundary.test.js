// Actual app Process/Render/timer owners and real GameSession/Renderer.
// The recording canvas and isolated room-entry fixture are unit boundaries,
// not another native replay or an earned normal-story/pixel-parity claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent } from '../src/game/state.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { extractRoomHost, loadRoomModules, makeRoomHost, makeRecordingRenderer } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const modules = await loadRoomModules(root);
const noop = () => {};

function fixture() {
  const { ctx: c } = makeRoomHost(extractRoomHost(source), modules, 230, 206);
  // Preserve the shipped room25 event11 -> F24 (cursor187,167 then text49).
  // Empty only C0 to isolate idle-room scheduling; the shipped C11/F24 and
  // original renderer data remain. This is not a claimed story entry.
  const originalMap = modules.originalContext.mapsJson.maps.find(map => map.id === 25);
  const isolatedMap = { ...originalMap, conditions: { ...originalMap.conditions,
    chunks: originalMap.conditions.chunks.map(chunk => chunk.id === 0 ? { ...chunk, hex: '' } : chunk) } };
  const session = new GameSession({ ...modules.originalContext, mapsJson: { maps: [isolatedMap] } });
  session.loadMap(25); session.drainEffects();
  const calls = [], paints = [], pending = [];
  let now = 1000, queuedFrame = null;
  Object.assign(c, modules.actions, {
    GAME_PACK: { id: 1 }, session, maps: session.mapsById,
    imageDimensions: modules.originalContext.imageDimensions,
    lastSnap: session.snapshot(), request: 1,
    screen: 'game', appHidden: false, paused: false, halt: false,
    nativeCursorOwner: null, pendingActions: [], secondary: null,
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null, pendingRoomTimerResume: null,
    quickSaveState: null, menuRepaintWanted: null, miniLoaderOwner: null,
    gameTickMs: 55, lastTick: 1000, lastPlaytimeTick: 1000,
    lastMenuTick: 0, lastQuickRetry: 0, playtimeMs: 0, menuTickCount: 0,
    MENU_CADENCE_MS: 50, lastGeometry: null,
    timerRun: { running: false, minutes: 0, endsAt: 0, remainingMs: 0 }, timerExpired: false,
    Date: { now: () => now },
    requestAnimationFrame: callback => { queuedFrame = callback; },
    gate: { isCurrent: token => token === c.request },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    nativeMenu: { isOpen: () => false, snapshot: () => ({ open: false }) },
    minimapController: { isOpen: () => false, getPlan: () => null },
    syncChrome: noop, notify: noop, paintSessionAcquisitionOverlay: async () => {},
    pauseWithBoundary: error => { throw error; }, reportError: error => { throw error; },
  });
  vm.runInContext(extractHostFunctions(source, [
    'createPaintOwner', 'createPlacedSpriteTracker', 'syncPlacedBank', 'renderGame',
    'currentNativeCursorOwner', 'consumeNativeWorldPoint', 'nativeCursorPaintReceipt', 'finishNativeCursorPaint',
    'frameLoop', 'nextTickAnchor', 'startTimer', 'stopTimer', 'pauseTimer', 'resumeTimer',
    'shouldResumeTimer', 'timerRemainingMs', 'tickTimer', 'finishNativeRoomTimerPaint', 'gameTouchClock',
    'pendingQuickSaveIsCurrent', 'processQuickSaveOpen',
    'nativeTitleReturnOwnsInput', 'processNativeTitleReturn',
  ]).source, c);
  c.paintOwner = c.createPaintOwner(); c.placedSprites = c.createPlacedSpriteTracker();
  const rec = makeRecordingRenderer(modules); c.renderer = rec.renderer;
  const timerRecord = modules.assets.singleImage(modules.manifest, 'i/_IMG_TN');
  const realRender = c.renderer.render.bind(c.renderer);
  c.renderer.render = async scene => {
    paints.push({ frame: c.gameFrame, clock: now, timer: scene.timer, wait: session.wait });
    calls.push('render-start');
    const result = await realRender(scene);
    calls.push('render-finished');
    return result;
  };
  const actualTick = session.tick.bind(session);
  session.tick = (...args) => { calls.push('Process'); return actualTick(...args); };
  const actualExpiry = session.fireTimerExpiry.bind(session);
  session.fireTimerExpiry = (...args) => {
    calls.push({ expiry: true, digits: rec.ops.filter(o => o.op === 'image' && o.url === timerRecord.src).length,
      frame: c.gameFrame, wait: session.wait, eventBefore: getSwitchEvent(session.game, 110) });
    return actualExpiry(...args);
  };
  const actualPaint = c.renderGame;
  c.renderGame = (...args) => { const task = actualPaint(...args); pending.push(task); return task; };
  session.execute({ id: 0, pc: 0 }, { opcode: 22, offset: 0, operands: Uint8Array.of(1) });
  c.processEffects(session.drainEffects(), c.request); c.lastSnap = session.snapshot();
  c.requestAnimationFrame(c.frameLoop);
  const flush = async () => { while (pending.length) await Promise.all(pending.splice(0)); };
  const frame = time => {
    now = time; assert.equal(typeof queuedFrame, 'function');
    const callback = queuedFrame; queuedFrame = null; callback(time);
  };
  const clear = () => { calls.length = 0; paints.length = 0; rec.ops.length = 0; };
  return { c, session, calls, paints, rec, frame, flush, clear, timerRecord,
    time: time => { now = time; }, expiry: () => calls.filter(x => x?.expiry) };
}

test('room expiry keeps its scheduled Process and final eight timer digits before F24, with no early repaint', async () => {
  const h = fixture();
  h.frame(60999); await h.flush();
  assert.equal(h.c.timerRemainingMs(), 1);
  assert.equal(h.session.wait, null);
  const before = h.c.gameFrame; h.clear();
  h.frame(61054); await h.flush();
  assert.equal(h.calls.filter(x => x === 'Process').length, 1);
  assert.equal(h.c.gameFrame, before + 1, 'expiry may not consume the due frame before Process');
  assert.equal(h.paints.length, 1, 'no old-room/event repaint burst on expiry');
  assert.equal(h.paints[0].wait, null, 'the completed picture still belongs to the room');
  // GameFrame_drawTimer 0x3d270..0x3d384 retains signed remaining time.
  assert.equal(h.paints[0].timer.remainingMs, -54);
  assert.equal(h.expiry().length, 1);
  assert.equal(h.expiry()[0].digits, 8, 'all eight actual timer image draws precede event110');
  assert.equal(h.expiry()[0].eventBefore, 0);
  assert.ok(h.calls.indexOf('Process') < h.calls.indexOf('render-start'));
  assert.ok(h.calls.indexOf('render-finished') < h.calls.indexOf(h.expiry()[0]));
  assert.equal(getSwitchEvent(h.session.game, 110), 1);
  assert.equal(h.c.timerRun.minutes, 0);
  assert.equal(h.session.wait, 'cursor');
  assert.equal(h.session.snapshot().funcId, 24);
  assert.equal(h.session.snapshot().pc, 1);
  assert.equal(h.c.paintOwner.busy(), false);
});

test('elapsed clock and non-due RAF cannot expire or repaint without the scheduled room frame', async () => {
  const h = fixture();
  h.frame(60999); await h.flush(); h.clear();
  h.time(61000);
  assert.equal(h.expiry().length, 0); assert.equal(getSwitchEvent(h.session.game, 110), 0);
  h.frame(h.c.lastTick + 45); await h.flush(); // strict55ms deadline minus10
  assert.equal(h.calls.length, 0); assert.equal(h.paints.length, 0);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(getSwitchEvent(h.session.game, 110), 0);
});

for (const status of ['stale', 'failed']) test(`a ${status} room paint cannot consume the timer expiry`, async () => {
  const h = fixture();
  h.frame(60999); await h.flush(); h.clear();
  h.c.renderer.render = async () => ({ status });
  const before = h.c.gameFrame;
  h.frame(61054); await h.flush();
  assert.equal(h.c.gameFrame, before + 1, 'Process still runs independently of paint success');
  assert.equal(h.expiry().length, 0);
  assert.equal(getSwitchEvent(h.session.game, 110), 0);
  assert.equal(h.session.wait, null);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.c.paintOwner.busy(), false);
});

test('in-flight room paint defers expiry and another RAF cannot add a Process or paint', async () => {
  const h = fixture();
  h.frame(60999); await h.flush(); h.clear();
  const actual = h.c.renderer.render.bind(h.c.renderer); let release;
  const latch = new Promise(resolve => { release = resolve; });
  h.c.renderer.render = async scene => { await latch; return actual(scene); };
  const before = h.c.gameFrame; h.frame(61054);
  assert.equal(h.c.gameFrame, before + 1);
  assert.equal(h.c.paintOwner.busy(), true);
  assert.equal(h.expiry().length, 0); assert.equal(getSwitchEvent(h.session.game, 110), 0);
  h.frame(61109);
  assert.equal(h.calls.filter(x => x === 'Process').length, 1);
  release(); await h.flush();
  assert.equal(h.expiry().length, 1); assert.equal(h.paints.length, 1);
  assert.equal(getSwitchEvent(h.session.game, 110), 1);
});

test('a replaced request cannot expire from the old successful pending room paint', async () => {
  const h = fixture();
  h.frame(60999); await h.flush(); h.clear();
  const actual = h.c.renderer.render.bind(h.c.renderer); let release;
  const latch = new Promise(resolve => { release = resolve; });
  h.c.renderer.render = async scene => { await latch; return actual(scene); };
  h.frame(61054); h.c.request = 2;
  release(); await h.flush();
  assert.equal(h.expiry().length, 0);
  assert.equal(getSwitchEvent(h.session.game, 110), 0);
  assert.equal(h.session.wait, null);
  assert.equal(h.c.timerRun.running, true);
});

test('an incidental zero-timer repaint is not an expiry receipt', async () => {
  const h = fixture();
  h.frame(60999); await h.flush(); h.clear();
  const before = h.c.gameFrame;
  h.time(61054); await h.c.renderGame(h.c.request); await h.flush();
  assert.equal(h.paints[0].timer.remainingMs, -54);
  assert.equal(h.expiry().length, 0);
  assert.equal(h.c.gameFrame, before);
  assert.equal(getSwitchEvent(h.session.game, 110), 0);
  assert.equal(h.session.wait, null);
});

test('timer samples after map decode, so a preflight crossing the deadline draws and expires the overdue timer', async () => {
  const h = fixture();
  const actual = h.c.renderer.render.bind(h.c.renderer); let release;
  const latch = new Promise(resolve => { release = resolve; });
  h.c.renderer.render = async scene => { await latch; return actual(scene); };
  h.frame(60999); h.time(61054); release(); await h.flush();
  assert.equal(h.paints[0].timer.remainingMs, -54);
  assert.equal(h.expiry().length, 1);
  assert.equal(getSwitchEvent(h.session.game, 110), 1);
  assert.equal(h.session.wait, 'cursor');
});

test('Approved ROP1-B26 (S09-V01): an overdue room paint shows full 00:00.00 (all 8 digits) before firing expiry', async () => {
  // GameFrame_drawTimer 0x3d240 clamped remainingMs to 0 under ROP1-B26,
  // drawing all eight digits, then 0x3d620 fires expiry.
  const h = fixture();
  h.frame(60999); await h.flush(); h.clear();
  h.frame(62000); await h.flush();
  assert.equal(h.paints[0].timer.remainingMs, -1000);
  assert.equal(h.expiry().length, 1);
  assert.equal(h.expiry()[0].digits, 8);
  assert.ok(h.calls.indexOf('render-finished') < h.calls.indexOf(h.expiry()[0]));
  assert.equal(h.c.timerRun.minutes, 0);
});

test('rearming the timer while a zero paint is in flight invalidates the old receipt', async () => {
  const h = fixture();
  h.frame(60999); await h.flush(); h.clear();
  const actual = h.c.renderer.render.bind(h.c.renderer); let release;
  const latch = new Promise(resolve => { release = resolve; });
  h.c.renderer.render = async scene => { await latch; return actual(scene); };
  h.frame(61054); h.c.startTimer(1, h.c.request); const replacement = h.c.timerRun;
  release(); await h.flush();
  assert.equal(h.expiry().length, 0);
  assert.equal(getSwitchEvent(h.session.game, 110), 0);
  assert.equal(h.c.timerRun, replacement);
  assert.equal(h.c.timerRemainingMs(), 60000);
});

for (const pack of [2, 3, 4, 5, 6]) test(`Pack${pack} retains the legacy immediate tickTimer expiry path`, () => {
  // Branch-isolation unit: only tickTimer/stopTimer are actual here. Its VM
  // and repaint callback are explicit doubles, not another pack's game proof.
  const calls = [], context = {
    timerRun: { running: true, minutes: 1, remainingMs: 1, endsAt: 1000 },
    Date: { now: () => 1001 }, timerExpired: false,
    nativeMenu: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, halt: false, mg: null,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null,
    session: { gamePack: { id: pack }, snapshot: () => ({ wait: null, queue: [] }),
      fireTimerExpiry: () => calls.push('expiry') },
    syncPlacedBank: noop, ensureTrack: noop, trackKeyFor: () => null, syncChrome: noop,
    paintOwner: { busy: () => false }, renderGame: () => calls.push('paint'),
  };
  vm.createContext(context);
  vm.runInContext(extractHostFunctions(source, ['tickTimer', 'stopTimer']).source, context);
  context.tickTimer(1);
  assert.deepEqual(calls, ['expiry', 'paint']);
  assert.equal(context.timerRun.minutes, 0);
});
