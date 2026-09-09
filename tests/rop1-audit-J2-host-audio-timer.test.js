/**
 * Proof suite: Pack-1 Host Audio, Clocks, and Lifecycle (Job J2).
 *
 * Audited IDs:
 *  1. minigame-gas-clock-never-resumes (MiniGame_Render 0x55084 TimerPause(0) on popup==-1)
 *  2. minigame-gas-gameover-unreachable (completed mini timer paint owns expiry)
 *  3. minigame-phantom-zero-countdown (drawTimer 0x3d27c limit==0 suppression)
 *  4. volume-level-granularity (OptionMenu_SetValue row 0 maps 0..5 by volumeLevel / 5)
 *  5. sfx-retrigger-dropped (PlayLoadedEffect 0x5c64c tail-calls MC_mdaPlay unconditionally)
 *  6. options-close-restores-bgm (OptionMenu in-game exit 0x5b33c does not reload BGM)
 *  7. menu-bgm-no-restart-on-return (MenuFrame_SetElementFunc 0x51ee4 reloads clip 8 on install)
 *  8. host-pause-button-freezes-gas-timer (GameFrame_Process 0x3dd68 auto-unpauses; no pause button)
 *  9. blur-pauses-clocks-but-not-the-frame-loop (MainFrame_HideNotify 0x4e294 unsets timer)
 * 10. no-30ms-tick-floor-after-stall (MyTimer_setTimerAfterPaint 0x567dc 30ms floor)
 * 11. tick-dropped-while-paint-in-flight (paintOwner.busy checked before nextTickAnchor)
 * 12. script-bgm-applies-immediately (EventMgr_onConditions cond-1 0x38d7c only writes _bgmIdx)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent } from '../src/game/state.js';
import { MiniGameSession } from '../src/minigames/session.js';
import { mountMiniGame } from '../src/minigames/view.js';
import { native565RasterCanvas } from '../src/render/native-presentation.js';
import { createMiniExitDom } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { fileURLToPath } from 'node:url';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function walk(node, fn) {
  if (!node || typeof node !== 'object') return;
  if (node.type) fn(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((child) => walk(child, fn));
    else if (value && typeof value === 'object') walk(value, fn);
  }
}

const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' });

function findFunctionNode(name) {
  let found = null;
  walk(ast, (node) => {
    if (found) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    if (node.type === 'ExportNamedDeclaration' && node.declaration?.type === 'FunctionDeclaration' && node.declaration.id?.name === name) {
      found = node.declaration;
    }
  });
  return found;
}

test('1. minigame-gas-clock-never-resumes: resumeTimer checks mg.miniPaused', () => {
  const resumeTimerNode = findFunctionNode('resumeTimer');
  assert.ok(resumeTimerNode, 'resumeTimer function exists');
  const code = appSource.slice(resumeTimerNode.start - 400, resumeTimerNode.end);
  assert.ok(code.includes('mgOpen: Boolean(mg && mg.miniPaused !== false)'), 'mgOpen checks miniPaused state, not just mg presence');
  assert.ok(code.includes('// [audit-J2]'), 'carries audit-J2 tag');
});

test('2. minigame-gas-gameover-unreachable: checkMiniRoomExpiry runs in frameLoop during mg', () => {
  const frameLoopNode = findFunctionNode('frameLoop');
  assert.ok(frameLoopNode, 'frameLoop function exists');
  const code = appSource.slice(frameLoopNode.start, frameLoopNode.end);
  assert.ok(code.includes('checkMiniRoomExpiry()'), 'checkMiniRoomExpiry is called in frameLoop when mg is mounted');
});

test('3. minigame-phantom-zero-countdown: only an armed timer is drawable, including paused zero', () => {
  // GameFrame_drawTimer 0x3d240: 0x3d288-0x3d294 gates on a nonzero
  // limit; 0x3d268-0x3d278 (paused) / 0x3d650-0x3d684 (running) retains
  // the signed remainder. Digit drawing precedes expiry at 0x3d60c.
  const clock = findFunctionNode('timerRemainingMs');
  let callback;
  walk(findFunctionNode('mountMinigame'), node => {
    if (node.type === 'Property' && node.key?.name === 'timerRemainingMs') callback = node.value;
  });
  assert.ok(clock); assert.ok(callback);
  const ctx = { GAME_PACK: { id: 1 }, Date: { now: () => 100000 }, timerPaintOwner: {} };
  vm.runInNewContext(`${appSource.slice(clock.start, clock.end)}
    this.readPaint = ${appSource.slice(callback.start, callback.end)};
    this.readClock = timerRemainingMs;`, ctx);
  const cases = [
    [{ minutes: 0, running: false, remainingMs: 0 }, null],
    [{ minutes: 1, running: false, remainingMs: 60000 }, 60000],
    [{ minutes: 1, running: false, remainingMs: 0 }, 0],
    [{ minutes: 1, running: false, remainingMs: 0, paintRemainingMs: -1000 }, -1000],
    [{ minutes: 1, running: true, endsAt: 159990 }, 59990],
    [{ minutes: 1, running: true, endsAt: 100000 }, 0],
    [{ minutes: 1, running: true, endsAt: 99000 }, -1000],
  ];
  for (const [timer, expected] of cases) {
    ctx.timerRun = timer;
    assert.equal(ctx.readPaint(), expected, JSON.stringify(timer));
    assert.equal(ctx.timerPaintOwner.timer, timer, 'receipt owner tracks the actual timer occurrence');
  }
  assert.equal(ctx.readClock(), 0, 'non-painter consumers still receive clamped remaining time');
  for (const id of [2, 3, 4, 5, 6]) {
    ctx.GAME_PACK = { id };
    assert.equal(ctx.readPaint(), 0, `pack ${id} keeps its clamped painter value`);
  }
});

test('4. volume-level-granularity: levels 0..5 scale by volumeLevel / 5', () => {
  // OptionMenu_SetValue 0x5afb0 multiplies by 20 and SetEffectVolume 0x5c4c4
  // multiplies again. Approved ROP1-B23 (S08-13): the port uses one linear step.
  const audioOwnerNode = findFunctionNode('createAudioOwner');
  assert.ok(audioOwnerNode, 'createAudioOwner function exists');
  const code = appSource.slice(audioOwnerNode.start, audioOwnerNode.end);
  assert.ok(
    code.includes('const level = volumeLevel / 5'),
    'createAudioOwner maps volumeLevel 0..5 to 0, 0.2, 0.4, 0.6, 0.8, 1',
  );
  assert.ok(
    !code.includes('volumeLevel === 0 ? 0 : 1'),
    'the GainNode is born at the same linear level, not saturated at 1',
  );
});

test('5. sfx-retrigger-dropped: playSfx retriggers existing live audio element', () => {
  // playSfx delegates to startSfx (native SoundPool prepare/start split); the keyed retrigger lives there.
  assert.ok(findFunctionNode('playSfx'), 'playSfx function exists');
  assert.ok(appSource.slice(findFunctionNode('playSfx').start, findFunctionNode('playSfx').end).includes('startSfx(src)'),
    'playSfx starts the effect through startSfx');
  const startSfxNode = findFunctionNode('startSfx');
  assert.ok(startSfxNode, 'startSfx function exists');
  const code = appSource.slice(startSfxNode.start, startSfxNode.end);
  assert.ok(code.includes("existing.currentTime = 0;"), 'resets currentTime to 0');
  assert.ok(code.includes("existing.play();"), 'calls play() on existing element');
  assert.ok(code.includes("return 'retriggered';"), "returns 'retriggered' status");
});

test('6. options-close-restores-bgm: secondaryOptionsCommit only unpauses BGM on title', () => {
  const commitNode = findFunctionNode('secondaryOptionsCommit');
  assert.ok(commitNode, 'secondaryOptionsCommit function exists');
  const code = appSource.slice(commitNode.start, commitNode.end);
  assert.ok(
    code.includes("if (phase === 'nogame' && bgmEnabled === true && !muted && !titleMusicServiced) unlockAudio();"),
    'unlockAudio only runs on phase === nogame when not already serviced',
  );
  assert.ok(!code.includes("if (phase === 'ingame' && bgmEnabled === true && !muted) unlockAudio();"), 'ingame close does not reload BGM');

  const ctx = {
    GAME_PACK: { id: 1 },
    secondary: { kind: 'options', phase: 'nogame', leaf: { values: [5, 0, 0, 3, 0], endings: [0, 0, 0] }, returnTo: { type: 'title-main' } },
    commitOptionsTransaction: () => ({ ok: true }),
    closeSecondary: () => {},
    unlocked: 0,
    unlockAudio: () => { ctx.unlocked++; },
    syncChrome: () => {},
    requestTitlePaint: () => {},
    requestMenuPaint: () => {},
    notify: () => {},
    screen: 'title',
    request: 1,
    bgmEnabled: true,
    muted: false,
    lastPanelSig: null,
  };
  vm.createContext(ctx);
  const fnDecl = appSource.slice(commitNode.start, commitNode.end);
  vm.runInContext(`${fnDecl}\nthis.secondaryOptionsCommit = secondaryOptionsCommit;`, ctx);

  // Behavioral check: title-only restart when titleMusicServiced is false
  ctx.unlocked = 0;
  ctx.secondaryOptionsCommit('cancel-commit', false);
  assert.equal(ctx.unlocked, 1, 'unlockAudio called on title return when not pre-serviced');

  // Behavioral check: no duplicate pre-serviced restart when titleMusicServiced is true
  ctx.secondary = { kind: 'options', phase: 'nogame', leaf: { values: [5, 0, 0, 3, 0], endings: [0, 0, 0] }, returnTo: { type: 'title-main' } };
  ctx.unlocked = 0;
  ctx.secondaryOptionsCommit('cancel-commit', true);
  assert.equal(ctx.unlocked, 0, 'unlockAudio not called when titleMusicServiced is true');

  // Behavioral check: in-game close does not reload BGM
  ctx.secondary = { kind: 'options', phase: 'ingame', leaf: { values: [5, 0, 0, 3, 0], endings: [0, 0, 0] }, returnTo: { type: 'overview' } };
  ctx.unlocked = 0;
  ctx.secondaryOptionsCommit('cancel-commit', false);
  assert.equal(ctx.unlocked, 0, 'unlockAudio not called for in-game options close');
});

test('7. menu-bgm-no-restart-on-return: a live BG08 survives MenuFrame return; a stopped clip still reloads', () => {
  // MenuFrame_SetElementFunc 0x51f24..0x51f30 always reloads clip 8.
  // Approved ROP1-B94 (S16-01): pack 1 skips that reload while clip 8 is playing.
  const syncNode = findFunctionNode('syncTitleDestinationMusic');
  assert.ok(syncNode, 'syncTitleDestinationMusic function exists');
  const players = [];
  const ctx = {
    GAME_PACK: { id: 1 }, screen: 'title', request: 7, titleMenu: { state: { view: 'main' } },
    muted: false, bgmEnabled: true, playingBgmKey: 'bgm:8', bgmPlayOk: true,
    gate: { isCurrent: token => token === 7 }, manifest: {}, bgmAudio: () => ({ src: 'bgm8.ogg' }),
    notify() {},
  };
  vm.createContext(ctx);
  vm.runInContext(`${appSource.slice(findFunctionNode('createAudioGuard').start, findFunctionNode('createAudioGuard').end)}
    ${appSource.slice(findFunctionNode('isAutoplayBlockError').start, findFunctionNode('isAutoplayBlockError').end)}
    ${appSource.slice(findFunctionNode('releaseAudioElement').start, findFunctionNode('releaseAudioElement').end)}
    ${appSource.slice(findFunctionNode('mediaErrorOf').start, findFunctionNode('mediaErrorOf').end)}
    ${appSource.slice(findFunctionNode('createAudioOwner').start, findFunctionNode('createAudioOwner').end)}
    ${appSource.slice(findFunctionNode('ensureTrack').start, findFunctionNode('ensureTrack').end)}
    ${appSource.slice(findFunctionNode('titleTrackKeyForView').start, findFunctionNode('titleTrackKeyForView').end)}
    ${appSource.slice(syncNode.start, syncNode.end)}
    this.syncTitleDestinationMusic = syncTitleDestinationMusic;
    this.ensureTrack = ensureTrack;
    this.createAudioOwner = createAudioOwner;`, ctx);
  ctx.audioOwner = ctx.createAudioOwner({ noticeSeqOf: () => 0, createPlayer(src) {
    const player = { src, currentTime: 0, paused: true,
      play() { this.paused = false; return Promise.resolve(); },
      pause() { this.paused = true; }, removeAttribute() { this.src = ''; }, load() {} };
    players.push(player); return player;
  } });
  ctx.ensureTrack('bgm:8', 7);
  players[0].currentTime = 12;
  ctx.syncTitleDestinationMusic('help', 'main');
  assert.equal(players.length, 1, 'a live clip 8 is not reloaded');
  assert.equal(players[0].currentTime, 12);
  assert.equal(players[0].src, 'bgm8.ogg');
  ctx.audioOwner.stopBgm();
  ctx.syncTitleDestinationMusic('help', 'main');
  assert.equal(players.length, 2, 'a stopped clip 8 is still loaded and played from the start');
  assert.equal(players[1].currentTime, 0);
  ctx.GAME_PACK = { id: 2 };
  ctx.audioOwner = ctx.createAudioOwner({ noticeSeqOf: () => 0, createPlayer(src) {
    const player = { src, currentTime: 0, paused: true,
      play() { this.paused = false; return Promise.resolve(); },
      pause() { this.paused = true; }, removeAttribute() { this.src = ''; }, load() {} };
    players.push(player); return player;
  } });
  const before = players.length;
  ctx.ensureTrack('bgm:8', 7);
  players.at(-1).currentTime = 9;
  ctx.syncTitleDestinationMusic('help', 'main');
  assert.equal(players.length, before + 2, 'packs 2-6 still reload clip 8 on return');
  assert.equal(players.at(-1).currentTime, 0);
});

test('8. host-pause-button-freezes-gas-timer: pack 1 has no host pause button', () => {
  let pauseIf = null;
  let pauseBtnHandler = null;
  walk(ast, (node) => {
    if (pauseIf) return;
    if (node.type !== 'IfStatement' || node.test?.name !== 'pauseBtn') return;
    const text = appSource.slice(node.start, node.end);
    if (text.includes('pauseBtn.remove()') || text.includes("addEventListener('click'")) pauseIf = node;
  });
  assert.ok(pauseIf, 'pauseBtn shell gate found');
  const block = appSource.slice(pauseIf.start, pauseIf.end);
  // Owner 2026-10-29: pack 1 removes the control. Activity hide/show remains.
  assert.ok(block.includes('GAME_PACK.id === 1'), 'pack 1 is excluded from the host pause control');
  assert.ok(block.includes('pauseBtn.remove()'), 'pack 1 detaches the shell button');
  walk(pauseIf, (child) => {
    if (pauseBtnHandler) return;
    if (child.type === 'CallExpression' && child.callee?.property?.name === 'addEventListener'
      && child.arguments?.[0]?.value === 'click') pauseBtnHandler = child.arguments[1];
  });
  assert.ok(pauseBtnHandler, 'packs 2-6 keep one pause click listener');
  const handlerCode = appSource.slice(pauseBtnHandler.start, pauseBtnHandler.end);
  assert.ok(!handlerCode.includes('onAppHidden('), 'the remaining callback is not a pack-1 HideNotify');
  assert.ok(!handlerCode.includes('onAppVisible('), 'the remaining callback is not a pack-1 ShowNotify');

  const tickTimerNode = findFunctionNode('tickTimer');
  assert.ok(tickTimerNode, 'tickTimer function exists');
  const tickCode = appSource.slice(tickTimerNode.start, tickTimerNode.end);
  assert.ok(!tickCode.includes('paused ||'), 'tickTimer does not bail out on paused');

  const frameLoopNode = findFunctionNode('frameLoop');
  const frameCode = appSource.slice(frameLoopNode.start, frameLoopNode.end);
  assert.ok(frameCode.includes('if (paused) tickTimer(request);'), 'frameLoop ticks gas timer while paused');
});

test('9. blur-pauses-clocks-but-not-the-frame-loop: appHidden pauses timer and freezes frameLoop', () => {
  const onAppHiddenNode = findFunctionNode('onAppHidden');
  assert.ok(onAppHiddenNode, 'onAppHidden function exists');
  const hideCode = appSource.slice(onAppHiddenNode.start, onAppHiddenNode.end);
  assert.ok(hideCode.includes('appHidden = true;'), 'sets appHidden = true');
  assert.ok(hideCode.includes('pauseTimerForAppHide();'), 'calls pauseTimerForAppHide()');

  const onAppVisibleNode = findFunctionNode('onAppVisible');
  assert.ok(onAppVisibleNode, 'onAppVisible function exists');
  const visCode = appSource.slice(onAppVisibleNode.start, onAppVisibleNode.end);
  assert.ok(visCode.includes('appHidden = false;'), 'sets appHidden = false');
  assert.ok(visCode.includes('lastTick = 0;'), 'resets lastTick');
  assert.ok(visCode.includes('lastPlaytimeTick = 0;'), 'resets lastPlaytimeTick');
  assert.ok(visCode.includes("if (GAME_PACK.id === 1 || screen === 'game') resumeTimerAfterAppShow();"), 'resumes timer if in game or pack 1');

  const frameLoopNode = findFunctionNode('frameLoop');
  const frameCode = appSource.slice(frameLoopNode.start, frameLoopNode.end);
  assert.ok(frameCode.includes('appHidden') && frameCode.includes('lastPlaytimeTick = now;'), 'frameLoop early-returns when appHidden is true');

  assert.ok(appSource.includes("document.addEventListener('visibilitychange'"), 'registers visibilitychange listener');
  assert.ok(appSource.includes("window.addEventListener('blur'"), 'registers blur listener');
  assert.ok(appSource.includes("window.addEventListener('focus'"), 'registers focus listener');
});

test('10. no-30ms-tick-floor-after-stall: nextTickAnchor enforces 30ms floor', () => {
  const anchorNode = findFunctionNode('nextTickAnchor');
  assert.ok(anchorNode, 'nextTickAnchor function exists');
  const code = appSource.slice(anchorNode.start, anchorNode.end);
  assert.ok(code.includes('Math.max(lastTick + period, now + 30 - period)'), 'clamps stall debt to now + 30 - period');

  const sandbox = {};
  vm.runInNewContext(`${code}; this.nextTickAnchor = nextTickAnchor;`, sandbox);
  const anchor = sandbox.nextTickAnchor;
  assert.equal(anchor(0, 2000, 55), 1975, '2000ms stall on 55ms period clamps to 1975 (25ms debt -> 30ms delay)');
  assert.equal(anchor(100, 5000, 50), 4980, '5000ms stall on 50ms period clamps to 4980 (20ms debt -> 30ms delay)');
  assert.equal(anchor(0, 66.67, 55), 55, 'normal due tick advances exactly one period');
});

test('11. ordinary room tick: paintOwner.busy check precedes its nextTickAnchor', () => {
  const frameLoopNode = findFunctionNode('frameLoop');
  assert.ok(frameLoopNode, 'frameLoop function exists');
  const code = appSource.slice(frameLoopNode.start, frameLoopNode.end);
  const busyIdx = code.indexOf('if (paintOwner.busy() || halt || !session) return;');
  // Earlier modal branches own separate cadence; compare the ordinary room
  // anchor after this exact room guard, not the first quicksave anchor.
  const anchorIdx = code.lastIndexOf('lastTick = nextTickAnchor(lastTick, now, gameTickMs);');
  assert.ok(busyIdx !== -1, 'paintOwner.busy check found');
  assert.ok(anchorIdx !== -1, 'nextTickAnchor call found');
  assert.ok(busyIdx < anchorIdx, 'paintOwner.busy check must happen BEFORE nextTickAnchor to prevent dropping ticks');
});

test('12. script-bgm-applies-immediately: script BGM stashed until mapEnter', () => {
  const processEffectsNode = findFunctionNode('processEffects');
  assert.ok(processEffectsNode, 'processEffects function exists');
  const code = appSource.slice(processEffectsNode.start, processEffectsNode.end);
  assert.ok(
    code.includes("pendingScriptBgm = effect.enabled === 0 ? 'stop' : `bgm:${effect.bgmId}`;"),
    'case bgm stashes pendingScriptBgm',
  );
  assert.ok(
    code.includes('if (pendingScriptBgm !== null) {'),
    'case mapEnter applies pendingScriptBgm',
  );
});

async function miniResultTimerBoundary(t, id, { armed = true } = {}) {
  // Unit component fixture, not a whole-story route: real VM opcode22/19,
  // real mounted view/controller keys, and exact app clock/exit/callback bodies.
  // Canvas readback/writeback are explicit doubles, not pixel proof.
  const env = createMiniExitDom(fileURLToPath(new URL('..', import.meta.url)));
  let view = null, closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    try { view?.destroy(); } finally { env.restore(); }
  };
  t.after(close);
  const session = new GameSession({
    mapsJson: { maps: [{ id: 900, imageId: 0, doors: [],
      conditions: { chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' },
        { id: 1, hex: `${armed ? '1601' : ''}13${id.toString(16).padStart(2, '0')}` }] } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } },
  });
  session.loadMap(900); session.inspect(1);
  for (let n = 0; n < 10 && session.wait !== 'minigame'; n += 1) session.tick();
  assert.equal(session.wait, 'minigame');
  let now = 100000;
  const noop = () => {};
  const canvas = env.dom.document.createElement('canvas'); canvas.width = 240; canvas.height = 400;
  const strip = env.dom.document.createElement('canvas'); strip.width = 107; strip.height = 11;
  const copies = [], put = canvas.getContext('2d').putImageData.bind(canvas.getContext('2d'));
  canvas.getContext('2d').putImageData = (pixels, x, y) => { put(pixels, x, y); copies.push(pixels); };
  const ctx = { session, mg: null, request: 1, paused: false, lastPanelSig: null, screen: 'game', halt: false,
    gate: { isCurrent: token => token === 1 }, canvas,
    renderer: { ctx: canvas.getContext('2d'), invalidate: noop, present: noop },
    native565RasterCanvas, GAME_PACK: session.gamePack, minigameTimerStrip: () => strip,
    timerExpired: false, timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    Date: { now: () => now }, nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false }, secondary: null,
    quickSaveOwnsInput: () => false, syncChrome: noop, consumeEntryEffects: noop,
    paintOwner: { busy: () => false }, renderGame: noop,
    pauseWithBoundary: error => { throw error; },
    destroyMinigame: () => { ctx.mg?.view.destroy(); ctx.mg = null; },
  };
  const names = ['timerRemainingMs', 'startTimer', 'stopTimer', 'pauseTimer',
    'shouldResumeTimer', 'resumeTimer', 'checkMiniRoomExpiry', 'onMiniExit',
    'miniExitDeliveryIsCurrent', 'retainMiniExitSurface',
    'miniTimerPaintIsCurrent', 'retainMiniTimerSurface', 'consumeMiniTimerPaint', 'handleMiniTimerPaint'];
  const source = names.map(name => { const node = findFunctionNode(name);
    assert.ok(node, name); return appSource.slice(node.start, node.end); }).join('\n');
  const callbacks = new Map();
  walk(findFunctionNode('mountMinigame'), node => {
    if (node.type === 'Property' && ['onTimerPause', 'onTimerPaint', 'timerRemainingMs'].includes(node.key?.name))
      callbacks.set(node.key.name, node.value);
  });
  assert.equal(callbacks.size, 3);
  vm.createContext(ctx);
  vm.runInContext(`${source}\n${[...callbacks].map(([name, node]) =>
    `this.${name}Callback = ${appSource.slice(node.start, node.end)};`).join('\n')}`, ctx);
  if (armed) ctx.startTimer(1, 1);
  ctx.pauseTimer(); // Actual instruction mount freezes a positive timer.
  const mini = new MiniGameSession({ id });
  const owner = ctx.timerPaintOwner = { sessionRef: session, token: 1, miniSession: mini, id,
    timer: ctx.timerRun, mounted: false, pending: null, consumed: false, failed: false };
  view = mountMiniGame(new env.support.El('div'), { session: mini, now: () => now,
    scheduler: { requestFrame: () => 1, cancelFrame: noop },
    assets: { timerStrip: () => strip }, timerRemainingMs: ctx.timerRemainingMsCallback,
    onTimerPaint: ctx.onTimerPaintCallback, onTimerPause: ctx.onTimerPauseCallback,
    onExit: result => ctx.onMiniExit(result),
  });
  const ctl = view.controller;
  ctx.mg = { id, session: mini, view, controller: ctl, miniPaused: true, timerPaintOwner: owner };
  owner.mounted = true; ctx.consumeMiniTimerPaint(owner);
  await new Promise(resolve => setImmediate(resolve)); // Finish this mounted view's timer-painter import.
  return { ctx, session, mini, ctl, copies, close, elapse: ms => { now += ms; } };
}

for (const id of [4, 5, 6]) for (const outcome of ['success', 'failure']) {
  for (const remaining of [0, -1, 1]) {
    test(`armed result timer boundary ID${id} ${outcome} remaining${remaining}: painted expiry precedes result ACK`, async t => {
      const h = await miniResultTimerBoundary(t, id);
      h.ctl.confirm();
      assert.equal(h.ctx.timerRun.running, true);
      if (outcome === 'success') {
        const answers = { 4: [9, 3, 1], 5: [4, 8, 6], 6: [4, 1, 5] };
        for (let column = 0; column < 3; column += 1) {
          for (let n = 0; n < answers[id][column]; n += 1)
            h.ctl.routeKeyEvent({ key: '8', code: 'Digit8' });
          if (column < 2) h.ctl.routeKeyEvent({ key: '6', code: 'Digit6' });
        }
      }
      h.elapse(60000 - remaining); h.ctx.checkMiniRoomExpiry();
      assert.equal(h.session.wait, 'minigame'); assert.equal(h.copies.length, 0);
      h.ctl.confirm(); // The real view paints the result and emits the timer receipt.
      assert.equal(h.mini.popup, outcome === 'success' ? 2 : 3);
      if (remaining <= 0) {
        assert.equal(h.session.wait, 'gameover');
        assert.equal(h.session.pendingRequest.id, 0);
        assert.equal(getSwitchEvent(h.session.game, 110), 1);
        assert.equal(getSwitchEvent(h.session.game, id === 4 ? 108 : 109), 0);
        assert.equal(h.ctx.mg, null); assert.equal(h.ctl.destroyed, true);
        assert.equal(h.copies.length, 1); assert.equal(h.copies[0].data.length, 240 * 400 * 4);
        assert.throws(() => h.ctl.confirm(), /destroyed/);
      } else {
        assert.equal(h.copies.length, 0);
        assert.equal(h.session.wait, 'minigame');
        assert.equal(h.ctx.timerRun.running, false);
        assert.equal(h.ctx.timerRun.remainingMs, 1);
        h.elapse(2000); h.ctx.checkMiniRoomExpiry();
        assert.equal(h.session.wait, 'minigame');
        assert.equal(getSwitchEvent(h.session.game, 110), 0);
        h.ctl.confirm(); assert.notEqual(h.session.wait, 'gameover');
        assert.equal(h.copies.length, 1, 'ACK retains the actual mounted mini surface before room loading');
        assert.equal(h.ctx.mg, null);
      }
    });
  }
}

test('never-started zero timer and positive instruction dwell never cause a phantom mini timeout', async t => {
  for (const armed of [false, true]) {
    const h = await miniResultTimerBoundary(t, 6, { armed });
    h.elapse(120000); h.ctx.checkMiniRoomExpiry(); h.ctl.sync();
    assert.equal(h.mini.popup, 0); assert.equal(h.session.wait, 'minigame');
    assert.equal(getSwitchEvent(h.session.game, 110), 0);
    assert.equal(h.ctx.timerRun.remainingMs, armed ? 60000 : 0);
    assert.equal(h.ctx.timerRemainingMsCallback(), armed ? 60000 : null); assert.equal(h.copies.length, 0);
    if (!armed) {
      h.ctl.confirm(); h.ctl.confirm();
      assert.equal(h.mini.popup, 3); assert.equal(h.session.wait, 'minigame');
      h.ctx.checkMiniRoomExpiry(); assert.equal(getSwitchEvent(h.session.game, 110), 0);
    }
    h.close();
  }
});
