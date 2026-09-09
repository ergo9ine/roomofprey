import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { parse } from 'acorn';
import { MiniGameSession } from '../src/minigames/session.js';
import { GameSession } from '../src/game/vm.js';
import { isRoomIdle } from '../src/game/player-actions.js';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const nodes = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(node => node.type === 'ExportNamedDeclaration' ? node.declaration : node);
function actual(name) {
  const node = nodes.find(n => n?.id?.name === name || n?.declarations?.some(d => d.id.name === name));
  assert.ok(node, name);
  return source.slice(node.start, node.end);
}
const definitions = ['createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement',
  'NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION',
  'mediaErrorOf', 'createAudioOwner', 'trackKeyFor', 'pack1MinigameTrackKey',
  'ensureTrack', 'desiredTrackKey', 'serviceNativeMapBgm', 'mountMinigame',
  'unlockAudio', 'toggleSoundMuted',
  'processEffects', 'nativeMapBgmKey'].map(actual).join('\n');
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

function fixture(pack = 1) {
  const events = [], players = [];
  const noop = () => {};
  const c = vm.createContext({
    GAME_PACK: { id: pack }, screen: 'game', request: 1, muted: false, bgmEnabled: true,
    gate: { isCurrent: token => token === c.request }, playingBgmKey: null, bgmPlayOk: true,
    nativeTitleDismissOwnsInput: () => false, isOptionsAudioHeld: () => false,
    soundBtn: { textContent: '', setAttribute: noop },
    session: { gamePack: { id: pack }, wait: 'minigame' }, mg: null,
    manifest: {}, bgmAudio: (_m, id) => ({ src: `bg-${id}.ogg` }),
    notify: noop, installFirstGestureHooks: noop, MiniGameSession,
    panelMinigame: null, slateLimits: () => undefined, minigameAssets: () => ({}),
    destroyMinigame: noop, closeNativeMenuSilent: noop, pauseTimer: noop, syncChrome: noop,
    timerRun: { minutes: 0 }, lastPanelSig: null,
    pack1Gesture: {}, pauseWithBoundary: error => { throw error; },
    mountMiniGame: (_panel, deps) => ({ session: deps.session, controller: {} }),
  });
  vm.runInContext(definitions, c);
  c.audioOwner = c.createAudioOwner({ nativeSoundPool: pack === 1, createPlayer(src) {
    const el = { src, currentTime: src.startsWith('eff-') ? 0 : 42, loop: false, paused: true, readyState: 4,
      play() { this.paused = false; events.push(['play', src, this.loop, this.currentTime]); return Promise.resolve(); },
      pause() { this.paused = true; events.push(['stop', src]); },
      removeAttribute() { this.src = ''; events.push(['free', src]); }, load: noop,
    };
    events.push(['load', src]); players.push(el); return el;
  } });
  return { c, events, players };
}

const readAsset = name => JSON.parse(fs.readFileSync(new URL(`../public/assets/${name}.json`, import.meta.url), 'utf8'));
function shippedSession() {
  const imageDimensions = {};
  for (const image of readAsset('manifest').images) for (const at of image.occurrences) {
    const match = /^mt\/_IMG_M_(\d+)$/.exec(at.recordName ?? '');
    if (match) imageDimensions[Number(match[1])] = { w: image.width, h: image.height };
  }
  return new GameSession({ mapsJson: readAsset('maps'), spritesJson: readAsset('sprites'), imageDimensions });
}

// loadResource 0x5061c/0x5062c selects header BG04 for map110;
// opcode18/loader9 never changes that clip (GameOver_load 0x3e644).
test('S16-V01 shipped map110 keeps header BG04 and its playhead through GameOver', async () => {
  const session = shippedSession();
  session.startNewGame({ route: 1, clearCount: 1 });
  let steps = 0;
  while (session.mapId !== 0 || session.wait === 'loader') {
    assert.ok(++steps < 600);
    if (session.wait === 'dialogue') session.advanceDialogue();
    if (session.wait === 'popup') session.dismissPopup();
    session.tick(); session.didRender(); session.drainEffects();
  }
  assert.equal(session.snapshot().bgm.id, 2, 'opening really selected BG02');
  session.enterMap(110);
  const entry = session.drainEffects();
  assert.equal(entry.some(e => e.type === 'bgm'), false, 'map110 C0 has no script BGM selection');
  const f = fixture(), noop = () => {};
  Object.assign(f.c, {
    session, pendingScriptBgm: null, portraits: { reset: noop }, placedSprites: { reset: noop },
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false,
    timerExpired: false, lastPlacedMapId: 0,
  });
  f.c.audioOwner.startBgm('bgm:2', 'bg-2.ogg');
  await flush();
  f.c.processEffects(entry, 1);
  await flush();
  const clip = f.players.at(-1);
  assert.equal(clip.src, 'bg-4.ogg');
  clip.currentTime = 19;
  f.events.length = 0;
  steps = 0;
  while (session.wait !== 'gameover') {
    assert.ok(++steps < 500);
    if (session.wait === 'dialogue') session.advanceDialogue();
    if (session.wait === 'popup') session.dismissPopup();
    session.tick(); session.didRender(); session.drainEffects();
    f.c.lastSnap = session.snapshot();
    f.c.serviceNativeMapBgm(1);
    f.c.ensureTrack(f.c.trackKeyFor(f.c.lastSnap), 1);
  }
  await flush();
  assert.equal(session.snapshot().bgm.id, 2, 'script selection is a separate retained value');
  assert.equal(f.c.desiredTrackKey(), 'bgm:4', 'requests use the native clip owner');
  assert.deepEqual(f.events, []);
  assert.equal(f.players.at(-1), clip);
  assert.equal(clip.currentTime, 19);
});

// MiniGame_LoadRes 0x561d0 dispatch: ID4 selects 0x5623c, which calls
// SM_loadBgSoundClip(2) at 0x56268/0x5626c and SM_PlayBg(1) at 0x56274/
// 0x56278 (the index SM_PlayBg reads back from _iBgIdx). MiniGame_ShowNotify
// 0x53b40/0x53b44 replays that same retained index; no minigame callback
// selects the room/script track. A shell mute/unmute retry must keep the
// mounted minigame's own selection (map22 lock puzzle ID4 = BG02) instead of
// falling back to the stale VM script selection.
test('S16-R11-V01 unmuting during the map22 ID4 lock puzzle retries its own BG02, not the stale script BG03', async () => {
  const f = fixture();
  f.c.session.wait = 'dialogue';
  f.c.lastSnap = { bgm: { id: 3, enabled: 1 } };
  f.c.audioOwner.startBgm('bgm:3', 'bg-3.ogg');
  await flush();
  f.c.session.wait = 'minigame';
  f.c.mountMinigame(4);
  await flush();
  assert.equal(f.c.mg?.id, 4);
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');
  f.events.length = 0;
  assert.equal(f.c.toggleSoundMuted(), true, 'first M mutes');
  assert.equal(f.c.toggleSoundMuted(), false, 'second M unmutes and retries');
  await flush();
  assert.deepEqual(f.events, [
    ['stop', 'bg-2.ogg'],
    ['free', 'bg-2.ogg'],
    ['load', 'bg-2.ogg'],
    ['play', 'bg-2.ogg', true, 0],
  ], 'the retry restarts BG02; the stale script BG03 is never requested');
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.equal(f.c.desiredTrackKey(), 'bgm:2', 'the mounted ID4 owns BG02 before the room/VM fallback');
});

test('S16-V01 native loader9 preserves playing index, backup, loop and clip identity', {
  skip: !fs.existsSync(new URL('../roomofprey1_64bit_v6.apk', import.meta.url)) && 'original pack-1 APK unavailable',
}, () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const r = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-s16-bgm-native.py', 'gameover-playing'],
    { cwd: new URL('..', import.meta.url), env, encoding: 'utf8', windowsHide: true, timeout: 60000 });
  assert.equal(r.status, 0, r.stderr || r.error?.message);
  const native = JSON.parse(r.stdout);
  assert.equal(native.before.index, 4); assert.equal(native.before.playing, 1);
  assert.equal(native.before.backup, 4); assert.notEqual(native.before.clip, 0);
  assert.equal(native.before_loop, 1); assert.equal(native.after_loop, 1);
  assert.deepEqual(native.after, native.before); assert.deepEqual(native.events, []);
});

// EventMgr_onMsgMapEvent 0x397d0 runs C0's first tick BEFORE load/play
// 0x3980c/0x39814. Shipped 117/F0 starts 52(6),49(6): setParam1
// 0x38888 submits EFF06; Map_SetEffShake 0x4f590 vibrates for 500ms.
test('S16-05 shipped final117 dispatches impact and vibration before entry BG07', async () => {
  const session = shippedSession(), entries = [];
  session.enterMap(117);
  let final;
  for (let i = 0; i < 500; i++) {
    const effects = session.drainEffects();
    if (effects.some(e => e.type === 'mapEnter')) entries.push(effects);
    if (effects.some(e => e.type === 'mapEnter') && effects.some(e => e.type === 'sound' && e.soundId === 6)) {
      final = effects; break;
    }
    if (session.wait === 'dialogue') session.advanceDialogue();
    if (session.wait === 'popup') session.dismissPopup();
    session.tick(); session.didRender();
    assert.equal(session.error, null);
  }
  assert.ok(final, 'unmodified F3/F2/F1 scripts reach final F0 without injected flags');
  assert.equal(entries.length, 4);
  const f = fixture(), noop = () => {};
  Object.assign(f.c, {
    session, pendingScriptBgm: null, portraits: { reset: noop }, placedSprites: { reset: noop },
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false,
    timerExpired: false, lastPlacedMapId: 117,
    playEffectSound: id => f.c.audioOwner.playSfx(`eff-${id}.ogg`),
    navigator: { vibrate: ms => f.events.push(['vibrate', ms]) },
  });
  f.c.audioOwner.startBgm('bgm:3', 'bg-3.ogg');
  await flush();
  f.events.length = 0;
  f.c.processEffects(final, 1);
  await flush();
  assert.deepEqual(f.events.filter(e => e[0] === 'play' || e[0] === 'vibrate'), [
    ['play', 'eff-6.ogg', false, 0], ['vibrate', 500], ['play', 'bg-7.ogg', true, 0],
  ]);
  assert.deepEqual(f.events.slice(0, 2), [['stop', 'bg-3.ogg'], ['free', 'bg-3.ogg']], 'entry release remains before C0');
});

test('S16 relevant map headers and complete scripts equal the APK VFS', {
  skip: !fs.existsSync(new URL('../roomofprey1_64bit_v6.apk', import.meta.url)) && 'original pack-1 APK unavailable',
}, () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const r = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-s16-bgm-native.py', 'corpus'],
    { cwd: new URL('..', import.meta.url), env, encoding: 'utf8', windowsHide: true, timeout: 60000 });
  assert.equal(r.status, 0, r.stderr || r.error?.message);
  const corpus = JSON.parse(r.stdout);
  assert.equal(corpus.header110, 4); assert.equal(corpus.final117, '34063106');
  assert.equal(corpus.ids.length, 9);
});

function installLifecycle(f) {
  const { c } = f, listeners = new Map(), noop = () => {};
  Object.assign(c, {
    document: { addEventListener: (name, fn) => listeners.set(name, fn) },
    window: { addEventListener: noop }, paused: false,
    pauseTimerForAppHide: noop, resumeTimerAfterAppShow: noop,
    pack1HostBoundary: { flush: noop }, isOptionsAudioHeld: () => false,
    lastSnap: { wait: 'dialogue', bgm: { id: 7, enabled: 1 } },
  });
  const at = source.indexOf("document.addEventListener('visibilitychange'");
  const block = nodes.find(n => n?.type === 'IfStatement' && n.start < at && n.end > at);
  assert.ok(block);
  vm.runInContext(source.slice(block.start, block.end), c);
  return hidden => { c.document.hidden = hidden; listeners.get('visibilitychange')(); };
}

// releaseMap 0x50bdc + EventMgr_onMsgMapEvent 0x397f4 skip a same index.
// Opcode18 0x39600 -> loader9 0x3dee4; GameOver_load 0x3e644 and its
// Null callbacks at 0x3e5c8 do not request music or run room firstDraw.
test('ROP1-B58 same-track ending keeps music through loader9 and GameOver', async () => {
  const f = fixture();
  f.c.session.wait = 'dialogue';
  f.c.audioOwner.startBgm('bgm:2', 'bg-2.ogg');
  await flush();
  f.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  f.c.ensureTrack('bgm:2', 1, { nativeMapLoad: true });
  await flush();
  assert.equal(f.players.length, 2, 'the released destination clip is reloaded');
  assert.equal(f.players.at(-1).paused, false);
  f.events.length = 0;
  f.c.session.wait = 'loader';
  f.c.ensureTrack('bgm:2', 1);
  f.c.session.wait = 'gameover';
  f.c.ensureTrack('bgm:2', 1);
  for (let i = 0; i < 4; i++) f.c.serviceNativeMapBgm(1);
  await flush();
  assert.deepEqual(f.events, []);
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
});

test('ROP1-B58 EventMgr Show preserves restored ending music and GameOver keeps that clip', async () => {
  const f = fixture();
  f.c.session.wait = 'dialogue';
  f.c.audioOwner.startBgm('bgm:2', 'bg-2.ogg');
  await flush();
  f.c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  f.c.ensureTrack('bgm:2', 1, { nativeMapLoad: true });
  f.c.ensureTrack('bgm:2', 1, { retry: true, nativeShow: true });
  f.c.serviceNativeMapBgm(1); f.c.serviceNativeMapBgm(1);
  await flush();
  const clip = f.players.at(-1);
  clip.currentTime = 31;
  f.events.length = 0;
  f.c.session.wait = 'gameover';
  f.c.ensureTrack('bgm:2', 1);
  assert.deepEqual(f.events, []);
  assert.equal(f.players.at(-1), clip);
  assert.equal(clip.currentTime, 31);
});

test('S16-04 native GameOver loader9 never reserves a silent clip', {
  skip: !fs.existsSync(new URL('../roomofprey1_64bit_v6.apk', import.meta.url)) && 'original pack-1 APK unavailable',
}, () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const r = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-s16-bgm-native.py', 'gameover'],
    { cwd: new URL('..', import.meta.url), env, encoding: 'utf8', windowsHide: true, timeout: 60000 });
  assert.equal(r.status, 0, r.stderr || r.error?.message);
  const native = JSON.parse(r.stdout);
  assert.deepEqual(native.after, native.before);
  assert.deepEqual(native.events, []);
});

// EventMgr_OnMsgEvent 0x3781c/0x37828 installs ShowNotifySM/HideNotifySM.
// MainFrame_ShowNotifySM 0x4e228 reserves PlayBg(1) even with a null clip;
// EventMgr_Render 0x39690 reloads and timerCB 0x568c8 plays in the same frame.
test('S16-03 real visibility Show reserves the silent cutscene independently of firstDraw', async () => {
  const f = fixture();
  const frame = installFramePump(f);
  const visible = installLifecycle(f);
  f.c.session.wait = 'dialogue';
  f.c.gameStep = () => { f.c.serviceNativeMapBgm(1); f.events.push(['event-render']); };
  f.c.audioOwner.startBgm('bgm:7', 'bg-7.ogg');
  await flush();
  f.c.audioOwner.markRoomTransition({ nativePack1: true, inherit: true });
  f.c.ensureTrack('bgm:7', 1, { nativeMapLoad: true });
  visible(true); visible(false);
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'requested');
  f.events.length = 0;
  frame();
  await flush();
  assert.deepEqual(f.events, [['load', 'bg-7.ogg'], ['event-render'], ['play', 'bg-7.ogg', true, 0]]);
});

for (const id of [0, 2]) test(`S16-03 mini${id} Null Show resumes its retained clip inside ShowNotify`, async () => {
  const f = fixture();
  const frame = installFramePump(f);
  const visible = installLifecycle(f);
  f.c.session.wait = 'minigame';
  f.c.audioOwner.startBgm('bgm:3', 'bg-3.ogg');
  await flush();
  f.c.mountMinigame(id);
  f.c.serviceNativeMapBgm(1); f.c.serviceNativeMapBgm(1);
  await flush();
  const clip = f.players.at(-1);
  clip.currentTime = 29;
  visible(true);
  f.events.length = 0;
  visible(false);
  await flush();
  // MainFrame_ShowNotify 0x4e234..0x4e280 unconditionally tail-calls ResumeSound 0x5c3c8.
  // Under Approved ROP1-B95, the retained player resumes inside Show, not at the frame tail.
  assert.deepEqual(f.events, [['play', 'bg-3.ogg', true, 29]], 'MainFrame_ShowNotify 0x4e280 ResumeSound resumes retained clip');
  f.c.frameLoop.miniFrame = () => f.events.push(['mini-render']);
  frame();
  await flush();
  assert.deepEqual(f.events, [['play', 'bg-3.ogg', true, 29], ['mini-render']]);
  assert.equal(f.players.at(-1), clip, 'the paused native clip is the same element');
  assert.equal(clip.currentTime, 29);
});

function installFramePump(f) {
  const { c } = f;
  const noop = () => {};
  let now = 1000;
  Object.assign(c, {
    requestAnimationFrame: noop, gameTickMs: 55, lastTick: now, lastPlaytimeTick: 0,
    lastMenuTick: 0, lastQuickRetry: 0, gameFrame: 0, paused: false, halt: null,
    appHidden: false, lastSnap: null, secondary: null,
    quickSaveState: null,
    paintOwner: { busy: () => false }, nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, pendingRoomTimerResume: null,
    processNativeTitleReturn: () => false, tickTimer: noop, checkMiniRoomExpiry: noop,
    // MIDASKernelManager::currentTime 0x690b8 reads ftime for timer samples.
    Date: { now: () => now },
    gameTouchClock: () => now,
    session: { gamePack: { id: 1 }, wait: null, snapshot: () => ({ wait: null }) },
    gameStep() { c.serviceNativeMapBgm(1, true); f.events.push(['render']); },
  });
  vm.runInContext(actual('frameLoop'), c);
  return () => { now += 60; c.frameLoop(now); };
}

// GameFrame_Process 0x3dd94/0x3ddb0, followed by timerCB 0x568c8:
// frame1 reserves then reloads; frame2 Process plays the inherited clip.
test('S16-02 the completed room frame tail loads before the second Process', async () => {
  const f = fixture();
  const frame = installFramePump(f);
  f.c.audioOwner.startBgm('bgm:2', 'bg-2.ogg');
  await flush();
  f.c.audioOwner.markRoomTransition({ nativePack1: true, inherit: true });
  f.c.audioOwner.markNativeRoomReturn();
  f.c.ensureTrack('bgm:2', 1, { nativeMapLoad: true });
  f.events.length = 0;
  frame();
  assert.deepEqual(f.events, [['render'], ['load', 'bg-2.ogg']]);
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'loaded');
  frame();
  await flush();
  assert.deepEqual(f.events.slice(2), [['play', 'bg-2.ogg', true, 0], ['render']]);
});

test('S16-01 admitted mini frame tails restore a released reserved clip without a room Process', async () => {
  const f = fixture();
  const frame = installFramePump(f);
  f.c.audioOwner.startBgm('bgm:3', 'bg-3.ogg');
  await flush();
  // Release the room clip before mini entry so no live clip exists to preserve under ROP1-B110.
  f.c.audioOwner.markRoomTransition({ nativePack1: true, inherit: true });
  f.c.mountMinigame(2);
  f.events.length = 0;
  f.c.frameLoop.miniFrame = () => f.events.push(['mini-render']);
  frame();
  assert.deepEqual(f.events, [['mini-render'], ['load', 'bg-3.ogg']]);
  f.c.frameLoop.miniFrame = () => f.events.push(['mini-render']);
  frame();
  await flush();
  assert.deepEqual(f.events.slice(2), [['mini-render'], ['play', 'bg-3.ogg', true, 0]]);
});

test('S16-02 a held event never fabricates firstDraw, and stale async tails cannot load', async () => {
  const f = fixture();
  const frame = installFramePump(f);
  f.c.audioOwner.startBgm('bgm:2', 'bg-2.ogg');
  await flush();
  f.c.audioOwner.markRoomTransition({ nativePack1: true, inherit: true });
  f.c.audioOwner.markNativeRoomReturn();
  f.c.ensureTrack('bgm:2', 1, { nativeMapLoad: true });
  f.events.length = 0;
  f.c.gameStep = () => f.c.serviceNativeMapBgm(1);
  frame(); frame();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'released');
  assert.deepEqual(f.events, []);
  let finish;
  f.c.gameStep = () => {
    f.c.serviceNativeMapBgm(1, true);
    return new Promise(resolve => { finish = resolve; });
  };
  frame();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'requested');
  assert.deepEqual(f.events, [], 'tail waits for this render transaction');
  f.c.request = 2;
  finish('painted');
  await flush();
  assert.deepEqual(f.events, [], 'old frame cannot service the new token');
});

// Approved ROP1-B110 (S16-04, round 9): MiniGame_LoadRes 0x561d8 -> releaseMap
// 0x50b70 -> SM_ReleaseBgSnd 0x50bdc freed the room clip and SM_PlayBg(1) at
// 0x56274/0x56278 + CheckAndPlayBGM 0x5c9f0 (0x5ca8c/0x5ca54) restarted it from
// 0:00 for IDs 0/2. Pack 1 preserves a live room clip across mountMinigame(0/2).
for (const [id, track] of [[0, 2], [0, 3], [2, 3]]) {
  test(`Approved ROP1-B110 (S16-04, round 9): mini${id} preserves live inherited BG0${track}`, async () => {
    const { c, events, players } = fixture();
    c.audioOwner.startBgm(`bgm:${track}`, `bg-${track}.ogg`);
    await flush();
    players[0].currentTime = 17.5;
    c.mountMinigame(id);
    assert.deepEqual(events.slice(2), []);
    assert.equal(c.audioOwner.snapshot().nativeRoomKey, `bgm:${track}`);
    assert.equal(c.audioOwner.snapshot().nativeRoomPhase, 'playing');
    assert.equal(c.pack1MinigameTrackKey(id), `bgm:${track}`);
    c.serviceNativeMapBgm(1);
    c.serviceNativeMapBgm(1);
    await flush();
    assert.deepEqual(events.slice(2), []);
    assert.equal(players.length, 1);
    assert.equal(players[0].paused, false);
    assert.equal(players[0].currentTime, 17.5);
    c.ensureTrack(`bgm:${track}`, 1);
    assert.equal(players.length, 1, 'snapshot requests retain the same live native clip');
    assert.equal(players[0].currentTime, 17.5);
  });
}

// Production-path regression for Approved ROP1-B110 (S16-04, round 9):
// Native MiniGame_LoadRes 0x561d0 (0x561d8 bl releaseMap 0x50b70 -> 0x50bdc
// SM_ReleaseBgSnd) freed the room clip and CheckAndPlayBGM 0x5c9f0 (0x5ca8c
// reload, 0x5ca54 PlayBgmSound) restarted it from 0:00 for IDs 0 and 2, while
// MiniGame_ShowNotify 0x53b08 (0x53b1c..0x53b3c) and MiniGame_Render 0x54d88
// (0x55064..0x5506c) leave IDs 0/2 on the inherited room selection.
test('Approved ROP1-B110 (S16-04, round 9): shipped Map 17 mini0 and Map 20 mini2 keep live room BGM across loader 8, Hide/Show and exit while IDs 1/3..6 and Packs 2..6 stay unchanged', async () => {
  async function runProductionRoute(mapId, expectedTrack, expectedMiniId, driveToLoader) {
    const f = fixture();
    const frame = installFramePump(f);
    const visible = installLifecycle(f);
    const session = shippedSession();
    const noop = () => {};
    Object.assign(f.c, {
      session, isRoomIdle, pendingScriptBgm: null, miniLoaderOwner: null,
      portraits: { reset: noop }, placedSprites: { reset: noop }, syncPlacedBank: noop,
      armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false,
      timerExpired: false, lastPlacedMapId: null, lastMapId: null, lastDialogueKey: null,
      pageIndex: 0, revealShown: 0, pagesCache: { key: null, pages: [] },
      retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 0, playtimeMs: 0,
      pendingCheckpointPlaytimeResume: null, pendingNativeQuickSave: null,
      pendingNativeMenuOpen: null, pendingQuickSaveIsCurrent: () => false,
      consumeNativeChoicePoint: noop, dialogueKeyOf: () => null,
      tickDialogueReveal: () => false, mapTitleText: () => null,
      playEffectSound: id => f.c.audioOwner.playSfx(`eff-${id}.ogg`),
      navigator: { vibrate: noop }, profile: null, localStorage: {},
      mergeProfile: (_p, x) => x, loadProfile: () => ({}), storeProfile: noop,
      startTimer: noop, stopTimer: noop, resumeTimer: noop,
      renderGame() { session.didRender(); }, wrapHalt: e => e,
      INSPECT: false,
    });
    vm.runInContext(actual('gameStep'), f.c);
    f.c.frameLoop.nativeTimer = { period: 55, deadline: 0, epoch: 0, busy: false };
    const bgmEvents = () => f.events.filter(e => typeof e[1] === 'string' && e[1].startsWith('bg-'));

    session.enterMap(mapId);
    f.c.processEffects(session.drainEffects(), 1);
    await flush();
    const advanceToIdleOrLoader = async () => {
      for (let i = 0; i < 250 && (session.wait !== null || session.snapshot().popup) && session.wait !== 'loader'; i++) {
        if (session.wait === 'dialogue') session.advanceDialogue();
        if (session.wait === 'popup') session.dismissPopup();
        frame();
        await flush();
        const held = session.takeHeldAcquisition?.();
        if (held) {
          session.openAcquisitionPopup(held);
          session.dismissPopup();
          frame();
          await flush();
        }
      }
    };
    await advanceToIdleOrLoader();
    assert.equal(session.wait, null);
    const roomClip = f.players.findLast(p => p.src === `bg-${expectedTrack}.ogg`);
    assert.ok(roomClip);
    assert.equal(roomClip.paused, false);
    const heldTime = expectedMiniId === 0 ? 24.75 : 31.25;
    roomClip.currentTime = heldTime;

    await driveToLoader(session, advanceToIdleOrLoader);
    assert.equal(session.wait, 'loader');
    assert.deepEqual(session.pendingLoader, {
      kind: 8, reason: 'event-minigame', originMapId: mapId, miniId: expectedMiniId,
    });
    assert.equal(roomClip.paused, false);
    assert.equal(roomClip.currentTime, heldTime);
    f.events.length = 0;

    // Pump loader 8 through real frameLoop -> gameStep -> mountMinigame(expectedMiniId).
    frame();
    await flush();
    assert.equal(session.wait, 'minigame');
    assert.equal(f.c.mg?.id, expectedMiniId);
    assert.equal(f.players.findLast(p => p.src.startsWith('bg-')), roomClip,
      `mini${expectedMiniId} keeps the live room player instance`);
    assert.equal(roomClip.paused, false);
    assert.equal(roomClip.currentTime, heldTime, `mini${expectedMiniId} does not seek room BGM back to 0`);
    assert.equal(f.c.desiredTrackKey(), `bgm:${expectedTrack}`);
    assert.equal(f.c.pack1MinigameTrackKey(expectedMiniId), `bgm:${expectedTrack}`);
    assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
    assert.deepEqual(bgmEvents(), []);

    // Two regular minigame frame tails keep the same live clip untouched.
    f.c.frameLoop.miniFrame = () => f.events.push(['mini-render']);
    frame();
    f.c.frameLoop.miniFrame = () => f.events.push(['mini-render']);
    frame();
    await flush();
    assert.deepEqual(bgmEvents(), []);
    assert.equal(roomClip.currentTime, heldTime);

    // Hide/Show inside mini0/mini2 hold-pauses and resumes at heldTime (ROP1-B95 + ResumeSound 0x5c3c8).
    visible(true);
    assert.equal(roomClip.paused, true);
    f.events.length = 0;
    visible(false);
    await flush();
    assert.deepEqual(f.events, [['play', `bg-${expectedTrack}.ogg`, true, heldTime]],
      'MainFrame_ShowNotify 0x4e280 ResumeSound resumes retained clip');
    f.c.frameLoop.miniFrame = () => f.events.push(['mini-render']);
    frame();
    await flush();
    assert.deepEqual(f.events, [['play', `bg-${expectedTrack}.ogg`, true, heldTime], ['mini-render']]);
    assert.equal(f.players.findLast(p => p.src.startsWith('bg-')), roomClip);
    assert.equal(roomClip.currentTime, heldTime);

    // Exiting the minigame reserves loader 7 (0x54274..0x5428c) and runs destination mapEnter/C0.
    // Map 17 C0 selects BG03 once flag 73 is set; Map 20 has no C0 BGM override, so its
    // destination index is the same BG03 the minigame kept (Approved ROP1-B245: the live clip
    // continues instead of restarting at 0:00; a different index still reloads at entry).
    f.events.length = 0;
    f.c.mg = null;
    session.resolveMinigame({ id: expectedMiniId, outcome: 'return' });
    f.c.processEffects(session.drainEffects(), 1);
    assert.equal(session.wait, 'loader');
    frame();
    await flush();
    if (mapId === 20) {
      assert.equal(f.players.findLast(p => p.src === `bg-${expectedTrack}.ogg`), roomClip,
        'loader 7 same-index mapEnter keeps the minigame room clip');
      assert.equal(roomClip.currentTime, heldTime);
    } else {
      const exitTrack = 3;
      const reloadedClip = f.players.findLast(p => p.src === `bg-${exitTrack}.ogg`);
      assert.ok(reloadedClip && reloadedClip !== roomClip, 'loader 7 mapEnter loads a different destination room BGM from 0');
      assert.equal(reloadedClip.currentTime, 0);
    }
  }

  // Shipped Map 17 (BG02): F22 -> F21 (item 29) -> F14 -> F11 (flag 73) -> use item 29 on C2 -> F7 opcode 19(0).
  await runProductionRoute(17, 2, 0, async (session, advance) => {
    session.inspect(5); await advance();
    session.inspect(5); await advance();
    session.inspect(2); await advance();
    session.inspect(2); await advance();
    session.selectUseSlot(0);
    session.setCursorType(1);
    session.inspect(2); await advance();
  });

  // Shipped Map 20 (BG03): C6 default branch -> F18 opcode 19(2).
  await runProductionRoute(20, 3, 2, async (session, advance) => {
    session.inspect(6); await advance();
  });

  // Non-inherited Pack 1 minigames (1 -> BG03, 3..6 -> BG02) still replace room BGM from 0:00.
  for (const [id, roomTrack, miniTrack] of [[1, 2, 3], [3, 3, 2], [4, 3, 2], [5, 3, 2], [6, 3, 2]]) {
    const f = fixture();
    f.c.audioOwner.startBgm(`bgm:${roomTrack}`, `bg-${roomTrack}.ogg`);
    await flush();
    f.players[0].currentTime = 15;
    f.events.length = 0;
    f.c.mountMinigame(id);
    await flush();
    assert.deepEqual(f.events, [
      ['stop', `bg-${roomTrack}.ogg`],
      ['free', `bg-${roomTrack}.ogg`],
      ['load', `bg-${miniTrack}.ogg`],
      ['play', `bg-${miniTrack}.ogg`, true, 0],
    ]);
  }

  // Packs 2..6 stay unchanged: mountMinigame(0/2) still stops the previous BGM.
  for (const pack of [2, 3, 4, 5, 6]) {
    for (const id of [0, 2]) {
      const f = fixture(pack);
      f.c.audioOwner.startBgm('bgm:2', 'bg-2.ogg');
      await flush();
      f.events.length = 0;
      f.c.mountMinigame(id);
      await flush();
      assert.deepEqual(f.events, [['stop', 'bg-2.ogg'], ['free', 'bg-2.ogg']]);
    }
  }
});

// Approved ROP1-B59 (S16-07): the APK's zero-initialized retained index is
// replaced by the latest request, so a cold session reserves nothing.
test('S16-01 cold session has no retained index to resolve before any clip existed', async () => {
  const f = fixture();
  f.c.mountMinigame(0);
  assert.equal(f.c.audioOwner.snapshot().nativeRoomKey, null);
  assert.deepEqual(f.events, []);
  f.c.serviceNativeMapBgm(1); f.c.serviceNativeMapBgm(1);
  await flush();
  assert.deepEqual(f.events, [], 'BG00 is not resurrected without a request');
});

test('S16-01 a disabled request supplies the retained index resolved before any clip existed', async () => {
  const f = fixture();
  f.c.bgmEnabled = false;
  f.c.ensureTrack('bgm:3', 1);
  f.c.bgmEnabled = true;
  f.c.mountMinigame(0);
  assert.equal(f.c.audioOwner.snapshot().nativeRoomKey, 'bgm:3');
  assert.deepEqual(f.events, []);
  f.c.serviceNativeMapBgm(1); f.c.serviceNativeMapBgm(1);
  await flush();
  assert.deepEqual(f.events, [['load', 'bg-3.ogg'], ['play', 'bg-3.ogg', true, 0]]);
});

for (const mode of ['mini', 'room', 'show']) test(`S16 native ${mode} reservation executes from the APK without inherited PYTHONPATH`, {
  skip: !fs.existsSync(new URL('../roomofprey1_64bit_v6.apk', import.meta.url)) && 'original pack-1 APK unavailable',
}, () => {
  const env = { ...process.env };
  delete env.PYTHONPATH;
  const r = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-s16-bgm-native.py', mode],
    { cwd: new URL('..', import.meta.url), env, encoding: 'utf8', windowsHide: true, timeout: 60000 });
  assert.equal(r.status, 0, r.stderr || r.error?.message);
  const native = JSON.parse(r.stdout);
  const index = mode === 'show' ? 7 : 2;
  assert.deepEqual(native.reservation, { index, clip: 0, playing: 1, backup: index });
  assert.equal(native.tail1.playing, 0);
  assert.notEqual(native.tail1.clip, 0);
  assert.equal(native.tail2.playing, 1);
  assert.deepEqual(native.events.filter(e => e[0] === 'play').map(e => e[2]), [1]);
});
