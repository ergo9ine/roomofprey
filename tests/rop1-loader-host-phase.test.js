import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { extractRoomHost, loadRoomModules, makeRoomHost, makeRecordingRenderer } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const modules = await loadRoomModules(root);
const plain = value => JSON.parse(JSON.stringify(value));

// Bounded owner-contract tests: actual VM bytecode, extracted app owners,
// and actual Renderer. The recording canvas/image adapter observes calls,
// not final pixels; original-APK framebuffer parity is a separate audit.
function map(id, code = '', extra = false) {
  return { id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }, ...(extra ? [{ id: 2, hex: '02' }] : [])] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: code }, ...(extra ? [{ id: 2, hex: '1969' }] : [])] },
    strings: { entries: [{ id: 0, text: 'destination' }] } };
}

function make({ origin = '1902', destination = '0e05', third = '', pack = 1,
  sameMapEvent = false, appSource = source } = {}) {
  const h = makeRoomHost(extractRoomHost(appSource), modules, 275, 206), c = h.ctx;
  const session = new GameSession({ mapsJson: { maps: [map(105, origin, sameMapEvent), map(2, destination), map(3, third)] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } }, nativeRandom: createPack1NativeRandom() });
  // These are shared-host scope controls, not execution of another APK.
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  session.loadMap(105);
  const initialEffects = session.drainEffects();
  Object.assign(c, { session, maps: session.mapsById, lastSnap: session.snapshot(), request: 1,
    pendingActions: [], menuRepaintWanted: null, lastGeometry: null, secondary: null,
    pendingNativeQuickSave: null, pendingNativeTitleReturn: null, quickSaveState: null,
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    paintSessionAcquisitionOverlay: async () => {}, takeOwnedAction: action => action,
    runAction: (_name, run) => run(1), syncChrome: () => {} });
  vm.runInContext(extractHostFunctions(appSource, [
    'createPaintOwner', 'createPlacedSpriteTracker', 'syncPlacedBank', 'renderGame', 'advanceInput',
    'timerRemainingMs', 'shouldResumeTimer', 'resumeTimer', 'tickTimer', 'frameLoop', 'nextTickAnchor',
    'pendingQuickSaveIsCurrent', 'processQuickSaveOpen', 'nativeTitleReturnOwnsInput',
    'processNativeTitleReturn', 'gameTouchClock',
  ]).source, c);
  c.paintOwner = c.createPaintOwner();
  c.placedSprites = c.createPlacedSpriteTracker();
  const recording = makeRecordingRenderer(modules), paints = [], receipts = [], batches = [], pending = [], renderRequests = [];
  c.renderer = recording.renderer;
  const render = c.renderer.render.bind(c.renderer);
  c.renderer.render = async scene => {
    const observed = { frame: c.gameFrame, mapId: session.mapId, wait: session.wait,
      revealed: c.revealShown, scene, beforeOps: recording.ops.length };
    const result = await render(scene);
    paints.push({ ...observed, status: result.status, afterOps: recording.ops.length });
    return result;
  };
  const didRender = session.didRender;
  session.didRender = function () { receipts.push({ mapId: this.mapId, frame: c.gameFrame }); return didRender.call(this); };
  const processEffects = c.processEffects;
  c.processEffects = (effects, token) => { batches.push(plain(effects)); return processEffects(effects, token); };
  c.processEffects(initialEffects, 1);
  const renderGame = c.renderGame;
  c.renderGame = (...args) => {
    renderRequests.push({ mapId: session.mapId, wait: session.wait });
    const p = renderGame(...args); pending.push(p); return p;
  };
  const flush = async () => { while (pending.length) await Promise.all(pending.splice(0)); };
  const step = async () => { c.gameStep(1); await flush(); assert.equal(recording.stack.length, 0); };
  return { c, session, paints, receipts, batches, recording, renderRequests, step, flush };
}

function replaceOnce(from, to) {
  assert.equal(source.split(from).length, 2, `Changed production seam: ${from}`);
  return source.replace(from, to);
}
const phases = h => h.batches.at(-1).filter(e => e.type === 'frameBoundary');
const paintRows = h => h.paints.map(({ frame, mapId, wait, revealed }) => ({ frame, mapId, wait, revealed }));

test('retired loader holds the last rendered room, resets textbox phase, and never acknowledges a paint', async () => {
  const h = make({ origin: '0e021902' });
  h.c.gameFrame = 28;
  await h.step();
  assert.equal(h.paints.at(-1).frame, 29);
  await h.step(); // delay ends and opcode25 requests its deferred yield
  assert.equal(h.session.wait, 'yield');
  const paints = h.paints.length, receipts = h.receipts.length, ops = h.recording.ops.length;
  h.c.pageIndex = 7; h.c.revealShown = 99; h.c.lastDialogueKey = 'old';
  await h.step();
  assert.equal(h.session.wait, 'loader'); assert.equal(h.session.mapId, 105);
  assert.equal(h.c.gameFrame, 0); assert.equal(h.c.pageIndex, 0); assert.equal(h.c.revealShown, 0);
  assert.equal(h.c.lastDialogueKey, null);
  assert.equal(h.paints.length, paints); assert.equal(h.receipts.length, receipts);
  assert.equal(h.recording.ops.length, ops); assert.equal(h.c.paintOwner.busy(), false);
  assert.deepEqual(phases(h).map(e => e.phase), ['retired']);
});

test('next public tick initializes destination and paints frame0, then ordinary tick paints frame1', async () => {
  const h = make(); h.c.gameFrame = 91;
  await h.step(); assert.equal(h.paints.length, 0);
  await h.step();
  assert.deepEqual(paintRows(h), [{ frame: 0, mapId: 2, wait: 'delay', revealed: 0 }]);
  assert.equal(h.session.delayTicks, 4);
  assert.deepEqual(h.receipts, [{ mapId: 2, frame: 0 }]);
  assert.equal(phases(h)[0].destinationRenderOwner, 'event');
  await h.step(); assert.equal(h.paints.at(-1).frame, 1); assert.equal(h.session.delayTicks, 3);
});

test('same-map C0 already idle paints frame0 instead of being mistaken for old-event EOF', async () => {
  const h = make({ origin: '', sameMapEvent: true });
  await h.step(); assert.equal(h.paints.length, 1);
  assert.equal(h.session.dispatchEvent(1, 2), true);
  h.c.lastSnap = h.session.snapshot();
  await h.step(); assert.equal(h.session.wait, 'loader'); assert.equal(h.paints.length, 1);
  await h.step();
  assert.equal(h.session.mapId, 105); assert.equal(h.session.wait, null);
  assert.equal(phases(h)[0].destinationRenderOwner, 'room');
  assert.deepEqual(paintRows(h).at(-1), { frame: 0, mapId: 105, wait: null, revealed: 0 });
  assert.equal(h.paints.length, 2); assert.equal(h.receipts.length, 2);
});

test('C0 delay1 ending in destination Render holds the old framebuffer; next idle frame is1', async () => {
  const h = make({ destination: '0e01' });
  await h.step(); await h.step();
  assert.equal(phases(h)[0].destinationRenderOwner, 'event');
  assert.equal(h.session.mapId, 2); assert.equal(h.session.wait, null);
  assert.equal(h.c.gameFrame, 0); assert.equal(h.paints.length, 0); assert.equal(h.receipts.length, 0);
  await h.step(); assert.deepEqual(paintRows(h), [{ frame: 1, mapId: 2, wait: null, revealed: 0 }]);
});

test('initialized then retired chain uses the last owner and never paints the intermediate map', async () => {
  const h = make({ destination: '1903', third: '0e05' });
  await h.step(); await h.step();
  assert.deepEqual(phases(h).map(e => [e.phase, e.targetMapId]), [['initialized', 2], ['retired', 3]]);
  assert.equal(h.session.mapId, 2); assert.equal(h.session.wait, 'loader');
  assert.equal(h.c.gameFrame, 0); assert.equal(h.paints.length, 0); assert.equal(h.receipts.length, 0);
  assert.deepEqual(h.renderRequests, [], 'retirement returns before even attempting a room render');
  await h.step(); assert.deepEqual(paintRows(h), [{ frame: 0, mapId: 3, wait: 'delay', revealed: 0 }]);
});

test('dialogue created in loader Process reveals on destination first Render at frame0', async () => {
  const h = make({ destination: '25ff00' });
  await h.step(); await h.step();
  assert.equal(phases(h)[0].dialogueReadyAtRenderStart, true);
  assert.deepEqual(paintRows(h), [{ frame: 0, mapId: 2, wait: 'dialogue', revealed: 1 }]);
  assert.equal(h.paints[0].scene.text.page.lines.flatMap(line => line.items).length, 1);
  await h.step(); assert.equal(h.paints.at(-1).revealed, 2); assert.equal(h.paints.at(-1).frame, 1);
});

test('dialogue created during destination Render holds its blank birth frame and reveals next tick', async () => {
  const h = make({ destination: '0e0125ff00' });
  await h.step(); await h.step();
  assert.equal(phases(h)[0].dialogueReadyAtRenderStart, false);
  assert.deepEqual(paintRows(h), [{ frame: 0, mapId: 2, wait: 'dialogue', revealed: 0 }]);
  // Approved ROP1-B140 (S09-01): blank birth frame suppresses the continue arrow until the page is fully revealed.
  assert.equal(h.paints[0].scene.arrow, null, 'Approved ROP1-B140 (S09-01): no continue arrow on blank birth frame');
  await h.step(); assert.equal(h.paints.at(-1).revealed, 1); assert.equal(h.paints.at(-1).frame, 1);
});

test('incidental actual renderGame calls cannot build, draw, or acknowledge loader-owned frames', async () => {
  const h = make(); await h.step();
  const serialized = h.session.serialize(); let builds = 0;
  const build = h.c.buildSceneState; h.c.buildSceneState = snap => { builds++; return build(snap); };
  await h.c.renderGame(1); await h.c.renderGame(1); await h.flush();
  assert.equal(builds, 0); assert.equal(h.recording.ops.length, 0);
  assert.equal(h.paints.length, 0); assert.equal(h.receipts.length, 0);
  assert.deepEqual(h.session.serialize(), serialized);
});

test('loader OK is dropped before an async paint queue; it cannot cut the next room delay', async () => {
  const h = make(); await h.step();
  assert.equal(h.c.paintOwner.begin(1), true);
  h.c.advanceInput(); h.c.advanceInput();
  assert.equal(h.c.pendingActions.length, 0);
  h.c.paintOwner.finish(1);
  await h.step(); assert.equal(h.session.delayTicks, 4);
  h.c.advanceInput(); assert.equal(h.session.delayTicks, 0, 'ordinary destination EventMgr key remains live');
});

test('ordinary busy-paint OK still queues and runs after its owning room paint', async () => {
  const h = make({ origin: '0e05' });
  h.c.paintOwner.begin(1); h.c.advanceInput(); assert.equal(h.c.pendingActions.length, 1);
  assert.equal(h.session.delayTicks, 5); h.c.paintOwner.finish(1);
  await h.c.renderGame(1); await h.flush();
  assert.equal(h.c.pendingActions.length, 0); assert.equal(h.session.delayTicks, 0);
  assert.equal(h.receipts.length, 1);
});

test('bare mapEnter resets the placed bank but is not a loader MainFrame boundary', () => {
  const h = make({ origin: '' }); h.c.gameFrame = 17; h.c.pageIndex = 2; h.c.revealShown = 4;
  h.c.placedSprites.commit(10, 3);
  h.c.processEffects([{ type: 'mapEnter', mapId: 105 }], 1);
  assert.equal(h.c.placedSprites.storedFor(10), 0);
  assert.equal(h.c.gameFrame, 17); assert.equal(h.c.pageIndex, 2); assert.equal(h.c.revealShown, 4);
});

test('retired loader and idle initialization keep timer paused; next room Process resumes it', async () => {
  const h = make({ destination: '' }); h.c.timerRun = { running: false, remainingMs: 1000 };
  await h.step(); assert.equal(h.c.timerRun.running, false);
  // LoadFrame_Process initializes and paints the room, but never invokes
  // GameFrame_Process's TimerPause(0) resume (@0x3dde4..0x3dde8).
  await h.step(); assert.equal(h.c.timerRun.running, false); assert.equal(h.paints[0].frame, 0);
  assert.equal(h.c.timerRun.remainingMs, 1000);
  await h.step(); assert.equal(h.c.timerRun.running, true); assert.equal(h.paints[1].frame, 1);
});

test('actual frameLoop holds loader Process while paint is busy, then services one boundary per due frame', async () => {
  const h = make();
  Object.assign(h.c, { requestAnimationFrame: () => {}, lastTick: 100, lastPlaytimeTick: 100,
    lastMenuTick: 0, lastQuickRetry: 0, playtimeMs: 0, gameTickMs: 55 });
  h.c.paintOwner.begin(1);
  h.c.frameLoop(155); await h.flush();
  assert.equal(h.session.wait, 'yield'); assert.equal(h.session.pendingMapId, 2);
  assert.equal(h.c.lastTick, 100); assert.equal(h.paints.length, 0);
  h.c.paintOwner.finish(1);
  h.c.frameLoop(155); await h.flush();
  assert.equal(h.session.wait, 'loader'); assert.equal(h.session.mapId, 105);
  assert.equal(h.c.lastTick, 155); assert.equal(h.paints.length, 0);
  h.c.frameLoop(210); await h.flush();
  assert.equal(h.session.mapId, 2); assert.equal(h.session.delayTicks, 4);
  assert.equal(h.paints.length, 1); assert.equal(h.paints[0].frame, 0);
});

for (const pack of [2, 3, 4]) {
  test(`shared-host pack${pack} keeps immediate opcode25 and nonzero first phase`, async () => {
    const h = make({ pack }); h.c.gameFrame = 17;
    await h.step();
    assert.equal(h.session.mapId, 2); assert.equal(h.session.wait, 'delay');
    assert.deepEqual(phases(h), []); assert.equal(h.paints[0].frame, 18);
    h.c.processEffects([{ type: 'frameBoundary', owner: 'loader', phase: 'retired' }], 1);
    assert.equal(h.c.gameFrame, 18, 'foreign typed effect must not reset another pack');
  });
}

test('negative control removing loader render guard visibly paints and acknowledges the retired room', async () => {
  const appSource = replaceOnce("if (session?.gamePack?.id === 1 && lastSnap?.wait === 'loader') return;", '');
  const h = make({ appSource }); await h.step(); await h.c.renderGame(1); await h.flush();
  assert.equal(h.paints.length, 1); assert.equal(h.paints[0].mapId, 105);
  assert.equal(h.receipts.length, 1); assert.ok(h.recording.ops.length > 0);
});

test('queued owner guard also rejects old loader input when the early loader guard is absent', async () => {
  const appSource = replaceOnce("if (session.gamePack?.id === 1 && inputSnap.wait === 'loader') return;", '');
  const h = make({ appSource }); await h.step(); h.c.paintOwner.begin(1); h.c.advanceInput();
  assert.equal(h.c.pendingActions.length, 1); h.c.paintOwner.finish(1);
  await h.step(); assert.equal(h.session.delayTicks, 4, 'old queued key must not cut the destination delay');
});

test('negative control removing both loader and queued-owner guards leaks OK into the destination', async () => {
  const withoutLoader = replaceOnce("if (session.gamePack?.id === 1 && inputSnap.wait === 'loader') return;", '');
  const owner = 'const owner = session.gamePack?.id === 1 ? {\n      session, request, mapId: inputSnap.mapId, wait: inputSnap.wait,';
  assert.equal(withoutLoader.split(owner).length, 2, 'Exact queued-input owner seam');
  const appSource = withoutLoader.replace(owner, owner.replace('session.gamePack?.id === 1', 'false'));
  const h = make({ appSource }); await h.step(); h.c.paintOwner.begin(1); h.c.advanceInput();
  assert.equal(h.c.pendingActions.length, 1); h.c.paintOwner.finish(1);
  await h.step(); assert.equal(h.session.delayTicks, 0, 'queued old-room input cuts destination delay');
});

test('negative control dropping loader reveal receipt reproduces a one-frame late direct-C0 textbox', async () => {
  const appSource = replaceOnce("&& loaderBoundary.dialogueReadyAtRenderStart === true ? session.dialogue : dialogueAtTickStart;",
    '&& false ? session.dialogue : dialogueAtTickStart;');
  const h = make({ appSource, destination: '25ff00' }); await h.step(); await h.step();
  assert.equal(h.paints[0].revealed, 0);
});

test('negative control using the first chain boundary wrongly requests an intermediate room render', async () => {
  const appSource = replaceOnce('const loaderBoundary = loaderBoundaries.at(-1);', 'const loaderBoundary = loaderBoundaries.at(0);');
  const h = make({ appSource, destination: '1903', third: '0e05' }); await h.step(); await h.step();
  assert.deepEqual(h.renderRequests, [{ mapId: 2, wait: 'loader' }]);
  assert.equal(h.paints.length, 0, 'independent incidental guard still protects visible surface');
});

test('negative control reverting same-map retirement inference suppresses the valid idle destination paint', async () => {
  const appSource = replaceOnce("const retiredEvent = eventRendered && snap.status === 'done' && isRoomIdle(snap);",
    "const retiredEvent = eventAtTickStart !== null && eventAtTickStart === snap.mapId && snap.status === 'done' && isRoomIdle(snap);");
  const h = make({ appSource, origin: '', sameMapEvent: true }); await h.step();
  assert.equal(h.session.dispatchEvent(1, 2), true); h.c.lastSnap = h.session.snapshot();
  await h.step(); await h.step();
  assert.equal(h.session.wait, null); assert.equal(h.paints.length, 1, 'only the pre-reload room painted');
});
