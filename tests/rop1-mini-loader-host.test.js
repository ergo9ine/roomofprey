import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { extractRoomHost, loadRoomModules, makeRoomHost, makeRecordingRenderer } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { HOST_NAMES, loadMiniExitModules, createMiniExitDom, createMiniExitHost } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8').replace(/\r\n/g, '\n');
const modules = await loadRoomModules(root);
const plain = x => JSON.parse(JSON.stringify(x));

// Real VM bytecode + extracted actual host + real room Renderer with a
// recording canvas. The mini-mount seam below records host ownership only;
// separate tests use the actual mini view/controller. Neither awards guest
// framebuffer parity or causal-pixel credit.
function make({ id = 0, pack = 1, appSource = source } = {}) {
  const h = makeRoomHost(extractRoomHost(appSource), modules, 275, 206), c = h.ctx;
  const map = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: `25ff0013${id.toString(16).padStart(2, '0')}` }] },
    strings: { entries: [{ id: 0, text: '}본문을 지운 뒤 미니게임&' }] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } }, nativeRandom: createPack1NativeRandom() });
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  session.loadMap(105); const initial = session.drainEffects();
  let time = 1000;
  const mounts = [], paints = [], receipts = [], effects = [], pending = [];
  Object.assign(c, { session, maps: session.mapsById, request: 1, lastSnap: session.snapshot(),
    miniLoaderOwner: null, mg: null, pendingActions: [], menuRepaintWanted: null, lastGeometry: null,
    pendingNativeQuickSave: null, pendingNativeTitleReturn: null, quickSaveState: null,
    secondary: null, screen: 'game', appHidden: false, paused: false, halt: false, gameTickMs: 55,
    lastTick: time, lastPlaytimeTick: time, lastMenuTick: 0, lastQuickRetry: 0, playtimeMs: 0,
    Date: { now: () => time }, requestAnimationFrame: () => {},
    gate: { isCurrent: token => token === c.request },
    GameHaltError: modules.core.GameHaltError, quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    paintSessionAcquisitionOverlay: async () => {}, takeOwnedAction: action => action,
    runAction: (_name, run) => run(c.request), syncChrome: () => {},
    pauseWithBoundary: error => { throw error; },
    mountMinigame: miniId => { mounts.push({ id: miniId, frame: c.gameFrame, wait: c.session.wait, time }); c.mg = { id: miniId }; },
  });
  vm.runInContext(extractHostFunctions(appSource, [
    'createPaintOwner', 'createPlacedSpriteTracker', 'syncPlacedBank', 'renderGame', 'advanceInput',
    'pauseTimer', 'timerRemainingMs', 'shouldResumeTimer', 'resumeTimer', 'tickTimer', 'frameLoop', 'nextTickAnchor',
    'skipEntryAllows',
    'pendingQuickSaveIsCurrent', 'processQuickSaveOpen', 'nativeTitleReturnOwnsInput',
    'processNativeTitleReturn', 'gameTouchClock',
  ]).source, c);
  c.paintOwner = c.createPaintOwner(); c.placedSprites = c.createPlacedSpriteTracker();
  const recording = makeRecordingRenderer(modules); c.renderer = recording.renderer;
  const render = c.renderer.render.bind(c.renderer);
  c.renderer.render = async scene => { const frame = c.gameFrame; const result = await render(scene);
    paints.push({ frame, wait: c.lastSnap.wait, status: result.status }); return result; };
  const didRender = session.didRender;
  session.didRender = function () { receipts.push({ frame: c.gameFrame, wait: this.wait }); return didRender.call(this); };
  const processEffects = c.processEffects;
  c.processEffects = (fx, token) => { effects.push(plain(fx)); return processEffects(fx, token); };
  c.processEffects(initial, 1);
  const renderGame = c.renderGame;
  c.renderGame = (...args) => { const result = renderGame(...args); pending.push(result); return result; };
  const flush = async () => { while (pending.length) await Promise.all(pending.splice(0)); assert.equal(recording.stack.length, 0); };
  const step = async () => { c.gameStep(c.request); await flush(); };
  const due = async () => { time += 55; c.frameLoop(time); await flush(); };
  return { c, session, mounts, paints, receipts, effects, recording, flush, step, due,
    setTime: t => { time = t; }, time: () => time };
}
function replaceOnce(needle, replacement) {
  assert.equal(source.split(needle).length, 2, 'Exact production guard/phase seam');
  return source.replace(needle, replacement);
}

for (let id = 0; id <= 6; id++) test(`actual host mini${id}: ACK paint -> held loader8 -> natural phase1 mount in separate55ms ticks`, async () => {
  const h = make({ id }); h.c.gameFrame = 39;
  assert.equal(h.session.requestDialogueAdvance(() => true), true);
  await h.due();
  assert.equal(h.session.wait, 'yieldTo'); assert.equal(h.c.gameFrame, 0);
  assert.equal(h.paints.length, 1); assert.equal(h.receipts.length, 1); assert.equal(h.mounts.length, 0);
  const ops = h.recording.ops.length;
  await h.due();
  assert.equal(h.session.wait, 'loader'); assert.equal(h.c.gameFrame, 0);
  assert.equal(h.paints.length, 1); assert.equal(h.receipts.length, 1); assert.equal(h.recording.ops.length, ops);
  assert.deepEqual(h.mounts, []);
  await h.c.renderGame(1); await h.flush();
  assert.equal(h.recording.ops.length, ops, 'incidental room render cannot overwrite reservation surface');
  await h.due();
  assert.equal(h.session.wait, 'minigame'); assert.equal(h.session.pendingLoader, null);
  assert.deepEqual(h.mounts, [{ id, frame: 1, wait: 'minigame', time: 1165 }]);
  assert.equal(h.paints.length, 1); assert.equal(h.receipts.length, 1);
  assert.equal(h.recording.ops.length, ops); assert.equal(h.c.miniLoaderOwner, null);
});

test('loader8 pauses gas at reservation, not one mount tick late; instruction birth remains paused', async () => {
  const h = make(); h.c.timerRun = { running: true, minutes: 1, endsAt: 6000, remainingMs: 5000 };
  h.session.requestDialogueAdvance(() => true); await h.due();
  assert.equal(h.c.timerRun.running, true);
  await h.due();
  assert.equal(h.c.timerRun.running, false); assert.equal(h.c.timerRun.remainingMs, 4890);
  await h.due();
  assert.equal(h.c.timerRun.running, false); assert.equal(h.c.timerRun.remainingMs, 4890);
  assert.equal(h.mounts[0].time, 1165);
});

test('loader8 uses natural phase wrap, not a hard-coded birth phase1', async () => {
  const h = make(); h.session.requestDialogueAdvance(() => true); await h.step(); await h.step();
  h.c.gameFrame = 1000; await h.step(); assert.equal(h.mounts[0].frame, 1001);
  const second = make(); second.session.requestDialogueAdvance(() => true); await second.step(); await second.step();
  second.c.gameFrame = 1001; await second.step(); assert.equal(second.mounts[0].frame, 0);
});

test('loader NullKey drops OK before paint queue and refuses keyboard/touch skip entry', async () => {
  const h = make(); h.session.requestDialogueAdvance(() => true); await h.step(); await h.step();
  const saved = h.session.serialize();
  h.c.paintOwner.begin(1); h.c.advanceInput(); h.c.paintOwner.finish(1);
  assert.deepEqual(h.c.pendingActions, []); assert.deepEqual(h.session.serialize(), saved);
  assert.equal(h.c.skipEntryAllows(h.session.snapshot()), false);
  h.session.setSkipEvent(true); assert.equal(h.session.skipping, false);
});

for (const [name, replace] of [
  ['request replacement', h => { h.c.request = 2; }],
  ['same-ID loader object replacement', h => { h.session.pendingLoader = { ...h.session.pendingLoader }; }],
  ['mini ID retarget', h => { h.session.pendingLoader.miniId = 1; }],
  ['map replacement', h => { h.session.mapId = 2; }],
  ['session replacement with inherited loader', h => {
    const replacement = make().session; replacement.wait = 'loader'; replacement.funcQueue = [];
    replacement.dialogue = null; replacement.pendingLoader = { ...h.session.pendingLoader };
    h.c.session = replacement;
  }],
]) test(`reserved mini loader cannot mount after ${name}`, async () => {
  const h = make(); h.session.requestDialogueAdvance(() => true); await h.step(); await h.step();
  replace(h);
  assert.throws(() => h.c.gameStep(h.c.request), /소유권/);
  assert.deepEqual(h.mounts, []); assert.equal(h.paints.length, 1);
});

test('stale tick token is rejected before VM mutation, and replacement during tick/effects cannot mount', async () => {
  const h = make(); h.session.requestDialogueAdvance(() => true); await h.step(); await h.step();
  const before = h.session.serialize(); h.c.request = 2; h.c.gameStep(1);
  assert.deepEqual(h.session.serialize(), before); assert.deepEqual(h.mounts, []);
  for (const seam of ['tick', 'effects']) {
    const q = make(); q.session.requestDialogueAdvance(() => true); await q.step(); await q.step();
    const replacement = make().session;
    if (seam === 'tick') { const original = q.session.tick.bind(q.session);
      q.session.tick = () => { const result = original(); q.c.session = replacement; return result; };
    } else { const original = q.c.processEffects;
      q.c.processEffects = (fx, token) => { original(fx, token); q.c.session = replacement; };
    }
    q.c.gameStep(1); assert.deepEqual(q.mounts, []); assert.equal(replacement.wait, 'dialogue');
  }
});

test('destroy lifecycle cancels the host loader identity even before a mini exists', async () => {
  const h = make(); h.session.requestDialogueAdvance(() => true); await h.step(); await h.step();
  vm.runInContext(extractHostFunctions(source, ['destroyMinigame']).source, h.c);
  h.c.panelMinigame = null; h.c.destroyMinigame();
  assert.equal(h.c.miniLoaderOwner, null);
  assert.throws(() => h.c.gameStep(1), /소유권/); assert.deepEqual(h.mounts, []);
});

test('negative control removing ordinary pre-mount increment exposes phase0 birth without masking timing', async () => {
  const appSource = replaceOnce("gameFrame = gameFrame > 1000 ? 0 : gameFrame + 1;\n      flashlightPhase = ((typeof flashlightPhase === 'number' ? flashlightPhase : 0) + 1) & 3; // Approved ROP1-B234 (S18-V03): advance with the counter.\n      miniLoaderOwner = null;",
    'miniLoaderOwner = null;');
  const h = make({ appSource }); h.session.requestDialogueAdvance(() => true);
  await h.due(); await h.due(); await h.due();
  assert.equal(h.mounts[0].frame, 0); assert.equal(h.mounts[0].time, 1165);
});

for (const pack of [2, 3]) test(`shared host Pack${pack} canary does not add Pack1 loader/pause/phase initialization`, async () => {
  const h = make({ pack }); h.session.advanceDialogue(); h.c.lastSnap = h.session.snapshot(); h.c.gameFrame = 7;
  await h.step(); assert.equal(h.session.wait, 'minigame');
  assert.deepEqual(h.mounts, [{ id: 0, frame: 7, wait: 'minigame', time: 1000 }]);
  assert.equal(h.effects.flat().some(e => e.type === 'frameBoundary'), false);
});

test('actual mini view/controller all seven IDs paint phase1 birth before exactly one scheduled phase2 frame', async () => {
  const m = await loadMiniExitModules(root), host = extractHostFunctions(source, HOST_NAMES);
  for (let id = 0; id <= 6; id++) {
    const env = createMiniExitDom(root); let h;
    try {
      h = createMiniExitHost(host, m, env, id);
      assert.equal(h.ctx.minigameAssets().frame(), 1); assert.equal(h.pending(), 1);
      assert.equal(h.mounted.controller.now(), 0); assert.equal(h.mounted.session.snapshot().popup, 0);
      const phase = h.ctx.gameFrame; h.mounted.controller.sync();
      assert.equal(h.ctx.gameFrame, phase, 'input/asset redraw does not advance phase');
      h.advanceFrame(0); assert.equal(h.ctx.gameFrame, 2); assert.equal(h.mounted.controller.now(), 0);
      assert.equal(h.pending(), 1); assert.equal(h.resolves.length, 0);
    } finally { h?.close(); env.restore(); }
  }
});

test('bounded mini-exit fixture stops at typed GameOver handoff with no invented terminal presenter or next service', async () => {
  const m = await loadMiniExitModules(root), host = extractHostFunctions(source, HOST_NAMES), env = createMiniExitDom(root);
  let h;
  try {
    h = createMiniExitHost(host, m, env, 4, { gasMs: 1 });
    await new Promise(resolve => setImmediate(resolve)); // Finish this view's timer-painter import.
    h.click('확인'); h.advance(1, { mini: false }); h.frame();
    // Advancing the host clock alone cannot invent a completed mini timer
    // paint. Run exactly the already-scheduled mini callback at this time.
    assert.equal(h.session.wait, 'minigame'); assert.equal(h.resolves.length, 0);
    assert.equal(h.surfaceCopies.length, 0); assert.equal(h.pending(), 1);
    h.advanceFrame(0);
    assert.equal(h.session.wait, 'camera'); assert.equal(h.session.pendingRequest, null);
    assert.equal(h.resolves.length, 1); assert.equal(h.pending(), 0); assert.equal(h.ctx.mg, null);
    assert.equal(h.resolves[0].result.outcome, 'timeout'); assert.equal(h.mounted.controller.destroyed, true);
    // Recording IO doubles establish the copy/teardown order, not pixels.
    assert.deepEqual(h.surfaceCopies, [{ width: 240, height: 400, bytes: 240 * 400 * 4 }]);
    assert.deepEqual(h.events.filter(e => ['invalidate-room-render', 'copy-mini-surface', 'restore-room-surface'].includes(e)),
      ['invalidate-room-render', 'copy-mini-surface', 'restore-room-surface']);
    assert.equal(h.ctx.ensureGameOverOwner(), null, 'explicit terminal-presentation scope exclusion, not a paint receipt');
    const frame = h.ctx.gameFrame, effects = h.effects.length;
    h.advance(100, { mini: false }); h.frame();
    assert.equal(h.session.wait, 'camera'); assert.equal(h.ctx.gameFrame, frame + 1);
    assert.equal(h.effects.length, effects + 1); assert.equal(h.resolves.length, 1);
    const snapshot = h.session.serialize();
    h.advance(100, { mini: false }); h.frame();
    assert.deepEqual(h.session.serialize(), snapshot);
  } finally { h?.close(); env.restore(); }
});
