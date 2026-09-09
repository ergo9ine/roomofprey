import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { createNativeCredits } from '../src/ui/native-credits.js';
import { trackNativeNotebookColor } from '../src/game/native-notebook-color.js';
import { loadLinkedText, getLinkedText } from '../src/resources/linked-text.js';
import {
  createMenuOwner, advanceOwner, restampState, createOptionsMenu, optionsKey, optionsTouch,
} from '../src/ui/native-secondary-menu.js';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const linkedText = loadLinkedText(JSON.parse(fs.readFileSync(new URL('../public/assets/linked-text.json', import.meta.url), 'utf8')));
const nodes = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .map(node => node.type === 'ExportNamedDeclaration' ? node.declaration : node);
function actual(name) {
  const matches = nodes.filter(node => node?.id?.name === name
    || node?.declarations?.some(decl => decl.id?.name === name));
  assert.equal(matches.length, 1, `unique production declaration ${name}`);
  return source.slice(matches[0].start, matches[0].end);
}
const definitions = [
  'NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION', 'createAudioGuard',
  'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner',
  'installFirstGestureHooks', 'trackKeyFor', 'pack1MinigameTrackKey',
  'titleTrackKeyForView', 'desiredTrackKey', 'ensureTrack', 'unlockAudio',
  'openRankingOverlay', 'toggleSoundMuted',
  'processEffects', 'ensureCreditsOwner',
  'setBgmEnabled', 'stopBgmPlayback', 'serviceNativeMapBgm',
].map(actual).join('\n');
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

function fixture(pack = 1, { readyState = 4, blockedPlay = 0, webAudio = false } = {}) {
  const players = [], calls = [], listeners = new Map(), ctxCalls = [], gains = [];
  let playCount = 0;
  const noop = () => {};
  const audioCtx = {
    state: 'running',
    destination: {},
    createMediaElementSource: () => ({ connect: noop }),
    createGain: () => {
      const node = { gain: { value: -1 }, connect: noop };
      gains.push(node);
      return node;
    },
    resume() {
      ctxCalls.push('resume');
      audioCtx.state = 'running';
      return Promise.resolve();
    },
  };
  const context = vm.createContext({
    GAME_PACK: { id: pack }, screen: 'game', request: 1,
    gate: { isCurrent: token => token === context.request, issue: () => context.request + 1 },
    muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: true,
    session: { wait: null }, lastSnap: { bgm: { id: 3, enabled: 1 } },
    mg: null, rankingOverlay: null, titleMenu: null, manifest: {},
    bgmAudio: (_manifest, id) => ({ src: `bg-${id}.ogg` }),
    nativeTitleDismissOwnsInput: () => false, isOptionsAudioHeld: () => false,
    notify: noop, toggleFullscreen: noop,
    document: { addEventListener: (name, fn) => listeners.set(name, fn) },
    window: { matchMedia: () => ({ matches: false }), addEventListener: noop },
  });
  vm.runInContext(definitions, context);
  context.audioOwner = context.createAudioOwner({
    nativeSoundPool: pack === 1,
    ...(webAudio ? { createAudioContext: () => audioCtx } : {}),
    createPlayer(src) {
      const el = {
        src, originalSrc: src, currentTime: 0, volume: 1, readyState, paused: true, removed: false,
        play() {
          el.paused = false;
          calls.push({ op: 'play', src });
          playCount++;
          return playCount === blockedPlay
            ? Promise.reject(Object.assign(new Error('gesture required'), { name: 'NotAllowedError' }))
            : Promise.resolve();
        },
        pause() { el.paused = true; calls.push({ op: 'stop', src }); },
        removeAttribute() { el.removed = true; el.src = ''; calls.push({ op: 'free', src }); },
        load: noop,
      };
      players.push(el);
      calls.push({ op: 'load', src });
      return el;
    },
  });
  return { context, players, calls, listeners, audioCtx, ctxCalls, gains,
    run: code => vm.runInContext(code, context),
    gesture: () => listeners.get('pointerup')({ isTrusted: true }),
  };
}

// MiniGame_LoadRes 0x561d8 releases BGM, but its common SM_PlayBg(1)
// at 0x56274/0x56278 records a pending retained-index request even for
// IDs0/2. Their Render 0x55064 skips its own service, but timerCB 0x568c8
// unconditionally calls CheckPlayBGM: 0x5ca8c/0x5ca88 reloads the index,
// then 0x5ca54 plays it on a later callback. Actual LoadRes+Initialize and
// sound-manager execution confirm BG03 replay for IDs0/2. Thus S16-03's
// sustained-silence premise is rejected. These tests pin selection only;
// they do not claim port/native callback timing parity.
for (const [id, key] of [[0, 'bgm:3'], [1, 'bgm:3'], [2, 'bgm:3'],
  [3, 'bgm:2'], [4, 'bgm:2'], [5, 'bgm:2'], [6, 'bgm:2']]) {
  test(`S16-03 mini${id} retry keeps the native eventual music selection`, async () => {
    const f = fixture();
    f.context.mg = { id };
    f.context.session.wait = 'minigame';
    f.context.lastSnap.bgm.id = Number(key.slice(4));
    f.run(`audioOwner.stopBgm(); ensureTrack(pack1MinigameTrackKey(${id}), request)`);
    await flush();
    const before = f.calls.filter(call => call.op === 'play').length;
    f.gesture();
    await flush();
    assert.equal(f.run('desiredTrackKey()'), key);
    assert.equal(f.context.audioOwner.snapshot().bgmKey, key);
    const afterGesture = before + (id === 0 || id === 2 ? 1 : 0);
    assert.equal(f.calls.filter(call => call.op === 'play').length, afterGesture);
    f.context.audioOwner.setMuted(true);
    f.context.audioOwner.setMuted(false);
    f.gesture();
    await flush();
    assert.equal(f.context.audioOwner.snapshot().bgmKey, key);
    assert.equal(f.calls.filter(call => call.op === 'play').length, afterGesture + 1);
  });
}

test('S16-03 other packs keep the room snapshot selection during minigames', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const f = fixture(pack);
    f.context.mg = { id: 0 };
    f.context.session.wait = 'minigame';
    assert.equal(f.run('desiredTrackKey()'), 'bgm:3');
  }
});

// NetMenu_OnMsgOpen 0x58708 -> res_freeBGMSound 0x5c62c stops/frees
// the clip. NetMenu_ShowNotify 0x58250 is bx lr. MenuFrame's return
// installs BG08 again at 0x51f24..0x51f30, after the network owner leaves.
test('S16-04 actual ranking owner holds music through gestures and mute recovery until return', async () => {
  const f = fixture();
  const noop = () => {};
  let intent;
  const layer = { hidden: true, querySelector: () => null };
  Object.assign(f.context, {
    screen: 'title', titleMenu: { state: { view: 'main' } },
    closeExitOverlay: noop, localStorage: {}, nativeRankReadPending: false,
    loadRank: () => null, createNativeNetworkMenu: () => ({}),
    ensureRankingLayer: () => layer,
    mountNativeNetworkMenu: (_doc, _layer, _controller, options) => {
      intent = options.onIntent;
      return { unmount: noop };
    },
    lastPanelSig: null, syncChrome: noop, paintRankingOverlay: noop,
    requestTitlePaint: noop, focusTitleSelection: noop,
  });
  f.run("ensureTrack('bgm:8', request)");
  await flush();
  assert.equal(f.run('openRankingOverlay()'), true);
  assert.equal(f.context.audioOwner.snapshot().bgmKey, 'stop');
  const before = f.calls.filter(call => call.op === 'play').length;
  f.gesture();
  f.run('toggleSoundMuted(); toggleSoundMuted()');
  f.run("ensureTrack('bgm:8', request, { retry: true })");
  await flush();
  assert.equal(f.calls.filter(call => call.op === 'play').length, before);
  assert.ok(f.context.rankingOverlay);
  intent({ type: 'return-main', selection: 3, restoreBgm: 8 });
  await flush();
  assert.equal(f.context.rankingOverlay, null);
  assert.equal(f.context.audioOwner.snapshot().bgmKey, 'bgm:8');
  assert.equal(f.calls.filter(call => call.op === 'play').length, before + 1);
});

// GameOver_StepLoad 0x3e250..0x3e260 unconditionally loads clip 7 and
// plays it. LoadBGMSound 0x5c950/0x5c960 creates/replaces the clip even
// for the same asset; MC_mdaClipCreate 0x63098..0x630bc allocates its
// separate handle. One loader initialization therefore starts at zero.
test('S16-05 credits reload BG07 once even when the ending already plays it', async () => {
  const f = fixture();
  f.context.session.wait = 'credits';
  f.run("ensureTrack('bgm:7', request)");
  await flush();
  f.players[0].currentTime = 42;
  f.run("processEffects([{ type: 'credits' }], request)");
  await flush();
  assert.equal(f.players.length, 2, 'StepLoad replaces the old BG07 clip');
  assert.equal(f.players[0].removed, true);
  assert.equal(f.players[1].currentTime, 0);
  const noop = () => {};
  Object.assign(f.context, {
    halt: null, lastSnap: { wait: 'credits', mapId: 33 }, terminalCredits: null,
    terminalGo: null, terminalOccurrence: 0, terminalSessionToken: 1,
    terminalNoteSessionRef: noop, destroyTerminalCredits: noop,
    linkedText, createNativeCredits, getLinkedText,
    renderer: { font: { drawGlyph: noop } },
  });
  const first = f.run('ensureCreditsOwner()');
  await first.preflight;
  assert.equal(f.run('ensureCreditsOwner()'), first);
  f.gesture();
  await flush();
  assert.equal(f.players.length, 2, 'owner installation and gesture coalesce with the new clip');
  assert.equal(f.calls.filter(call => call.op === 'play').length, 2);
});

function installSwap(f, pack = 1) {
  const noop = () => {};
  Object.assign(f.context, {
    // releaseMap 0x50be0 -> SM_ReleaseEffSnd 0x5c3c4 is a no-op. Run
    // swapSession with its real decorator, preserving every SFX assertion.
    trackNativeNotebookColor,
    quickSaveGen: 0, destroyMinigame: noop, closeNativeMenuSilent: noop,
    closeTitleMenuSilent: noop, paintOwner: { reset: noop }, stopTimer: noop,
    portraits: { reset: noop }, placedSprites: { reset: noop },
    minimapController: { forceClose: noop }, dialogueKeyOf: () => null,
    syncChrome: noop, renderGame: noop, INSPECT: false,
    nextSession: { gamePack: { id: pack }, wait: null,
      snapshot: () => ({ mapId: 0, bgm: { stopped: true } }) },
  });
  f.run(actual('swapSession'));
}

// GameFrame_ReleaseRes 0x3d22c -> releaseMap 0x50bdc/0x50be0:
// SM_ReleaseBgSnd frees BGM, but SM_ReleaseEffSnd 0x5c3c4 is bx lr.
// Session/map installation must retain the global sample bank and streams.
test('S16-06 actual Pack1 session swap preserves a live effect; master mute still stops it', async () => {
  const f = fixture();
  installSwap(f);
  f.context.audioOwner.playSfx('eff-4.ogg');
  await flush();
  assert.equal(f.context.audioOwner.snapshot().liveSfx, 1);
  const stream = f.players.find(el => !el.removed && !el.paused);
  assert.ok(stream);
  f.run('swapSession(nextSession)');
  await flush();
  assert.equal(f.context.request, 2);
  assert.equal(f.context.audioOwner.snapshot().liveSfx, 1);
  assert.equal(stream.paused, false);
  assert.equal(stream.removed, false);
  f.run('toggleSoundMuted()');
  assert.equal(f.context.audioOwner.snapshot().liveSfx, 0);
  assert.equal(stream.removed, true);
});

test('S16-06 a pending Pack1 sample play crosses the actual session swap', async () => {
  const f = fixture(1, { readyState: 0 });
  installSwap(f);
  assert.equal(f.context.audioOwner.playSfx('eff-4.ogg'), 'pending-load');
  const loader = f.players[0];
  f.run('swapSession(nextSession)');
  loader.readyState = 4;
  loader.oncanplaythrough();
  await flush();
  assert.equal(f.calls.filter(call => call.op === 'play' && call.src === 'eff-4.ogg').length, 1);
  assert.equal(f.context.audioOwner.snapshot().liveSfx, 1);
});

test('S16-06 other-pack session swaps and explicit full reset retain effect cleanup', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const f = fixture(pack);
    installSwap(f, pack);
    f.context.audioOwner.playSfx('eff-4.ogg');
    await flush();
    f.run('swapSession(nextSession)');
    assert.equal(f.context.audioOwner.snapshot().liveSfx, 0);
    assert.equal(f.players[0].removed, true);
  }
  const f = fixture();
  f.context.audioOwner.playSfx('eff-4.ogg');
  await flush();
  f.context.audioOwner.resetSession();
  assert.equal(f.context.audioOwner.snapshot().liveSfx, 0);
});

// SoundMgr_extern_init 0x5c23c/0x5c24c initializes _iBgIdx=0.
// LoadBGMSound 0x5c924..0x5c938 returns while BGM is off, before the
// index stores 0x5c9a4/0x5c9ac. GameFrame_Process 0x3dd94 services BGM
// before firstDraw's PlayBg at 0x3ddb0; CheckAndPlayBGM 0x5ca8c/0x5ca88
// later reloads the retained default. This stale BG00 is an original bug.
test('ROP1-B59 cold BGM-OFF launch then in-game enable loads the latest room track in delayed phases', async () => {
  const f = fixture();
  f.context.screen = 'title';
  f.run('setBgmEnabled(false)');
  f.run("ensureTrack('bgm:8', request)");
  f.context.screen = 'game';
  f.run("audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:3' }); ensureTrack('bgm:3', request, { nativeMapLoad: true })");
  assert.equal(f.players.length, 0, 'disabled title and room requests remember selection without creating players');
  f.run('stopBgmPlayback({ nativeFree: true })');
  f.context.isOptionsAudioHeld = () => true;
  f.run('setBgmEnabled(true)');
  assert.equal(f.players.length, 0, 'enabling inside options cannot load or play');
  f.context.isOptionsAudioHeld = () => false;
  f.context.audioOwner.markNativeRoomReturn();
  f.run('serviceNativeMapBgm(request, true); ensureTrack(desiredTrackKey(), request)');
  assert.equal(f.players.length, 0);
  assert.equal(f.context.audioOwner.snapshot().nativeRoomKey, 'bgm:3');
  assert.equal(f.context.audioOwner.snapshot().nativeRoomPhase, 'requested');
  f.run('serviceNativeMapBgm(request, true); ensureTrack(desiredTrackKey(), request)');
  assert.equal(f.players.length, 1);
  assert.equal(f.players[0].originalSrc, 'bg-3.ogg');
  assert.equal(f.calls.filter(call => call.op === 'play').length, 0, 'reload-only owner call');
  f.run('serviceNativeMapBgm(request, true)');
  await flush();
  assert.equal(f.context.audioOwner.snapshot().bgmKey, 'bgm:3');
  assert.equal(f.calls.filter(call => call.op === 'play').length, 1);
});

function installTitleLifecycle(f, view = 'title') {
  const noop = () => {};
  Object.assign(f.context, {
    screen: 'title', titleMenu: { state: { view } }, mg: null, paused: false,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 0,
    pendingCheckpointPlaytimeResume: null, lastPlaytimeTick: 0,
    pack1HostBoundary: { flush: noop }, gameTouchClock: () => 1000,
    pauseTimerForAppHide: noop, resumeTimerAfterAppShow: noop,
    titleFrame: 0, TITLE_FRAME_COUNT: 16, titleLayout: { background: {} },
    singleImage: () => ({ src: 'art', format: 'png' }), childItems: () => [], titleOps: () => [],
    renderer: { render: async () => 'painted', present: () => f.calls.push({ op: 'present' }) },
  });
  f.run(actual('drawTitle'));
  const at = source.indexOf("document.addEventListener('visibilitychange'");
  const block = nodes.filter(node => node?.type === 'IfStatement' && node.start < at && node.end > at);
  assert.equal(block.length, 1, 'actual background lifecycle block');
  f.run(source.slice(block[0].start, block[0].end));
  return hidden => {
    f.context.document.hidden = hidden;
    f.listeners.get('visibilitychange')();
  };
}

// TitleFrame_ShowNotify 0x5dd30/0x5dd34 only clears the first-render latch.
// Render 0x5dea8/0x5deb8 reaches PlayBg at 0x5e124..0x5e130 next time;
// that explicit call precedes drawing at 0x5e138. timerCB 0x568c8 also
// services BGM after MainFrame_Render, without moving the explicit call.
// MainFrame_ShowNotify 0x4e260/0x4e280 does not issue a new PlayBgmSound.
test('S16-V01 / S07-02 title held clip resumes inside Show, while a released player waits for title render before graphics', async () => {
  // 1. Held clip (Approved ROP1-B95 + S07-02): MainFrame_ShowNotify 0x4e280 ->
  // ResumeSound 0x5c3c8 resumes the paused player inside Show before drawTitle.
  const held = fixture();
  const heldVisibility = installTitleLifecycle(held);
  held.run("ensureTrack('bgm:8', request)");
  await flush();
  held.players[0].currentTime = 42;
  heldVisibility(true);
  heldVisibility(false);
  await flush();
  assert.equal(held.players.length, 1);
  assert.equal(held.players[0].paused, false);
  assert.equal(held.players[0].currentTime, 42);
  assert.equal(held.calls.filter(call => call.op === 'play').length, 2, 'ResumeSound resumes held BG08 inside Show');
  held.gesture();
  await held.run('drawTitle(request)');
  await flush();
  assert.equal(held.players.length, 1);
  assert.equal(held.calls.filter(call => call.op === 'play').length, 2);

  // 2. Released player: AudioBridge.resumeMusic returns -1, so TitleFrame_Render
  // 0x5e128 requests playback on the next render before graphics at 0x5e138.
  const f = fixture();
  const visibility = installTitleLifecycle(f);
  f.run("ensureTrack('bgm:8', request)");
  await flush();
  visibility(true);
  f.context.audioOwner.pauseBgm(); // release hold so Show enters deferBgmToRender
  visibility(false);
  f.gesture();
  await flush();
  assert.equal(f.calls.filter(call => call.op === 'play').length, 1, 'released player waits for TitleFrame_Render');
  f.context.renderer.render = async () => {
    f.calls.push({ op: 'render' });
    assert.equal(f.calls.filter(call => call.op === 'play').length, 2, 'TitleFrame_Render requests playback before graphics');
    return 'busy';
  };
  await f.run('drawTitle(request)');
  assert.equal(f.calls.filter(call => call.op === 'play').length, 2, 'the render callback owns audio even if the web paint is busy');
  f.context.renderer.render = async () => 'painted';
  await f.run('drawTitle(request)');
  await flush();
  assert.equal(f.players.length, 2);
  assert.equal(f.players[1].currentTime, 0);
  const graphics = f.calls.findIndex(call => call.op === 'render');
  assert.ok(f.calls.findLastIndex(call => call.op === 'play') < graphics, 'explicit PlayBg precedes title graphics');
  await f.run('drawTitle(request)');
  assert.equal(f.players.length, 2, 'only the first render callback restarts');
});

test('S16-V01 blocked render-owned play keeps real gesture recovery', async () => {
  const f = fixture(1, { blockedPlay: 2 });
  const visibility = installTitleLifecycle(f);
  f.run("ensureTrack('bgm:8', request)");
  await flush();
  visibility(true);
  visibility(false);
  await f.run('drawTitle(request)');
  await flush();
  assert.equal(f.context.audioOwner.snapshot().blocked, true);
  f.gesture();
  await flush();
  assert.equal(f.context.audioOwner.snapshot().ok, true);
  // Approved ROP1-B95 (S16-02): the resumed play is the same element. Autoplay
  // rejection still releases it, and the gesture builds one replacement.
  assert.equal(f.players.length, 2);
});

test('S16-V01 an in-flight render cannot consume a newer released-player hide/show intent', async () => {
  const f = fixture();
  const visibility = installTitleLifecycle(f);
  f.run("ensureTrack('bgm:8', request)");
  await flush();
  visibility(true);
  f.context.audioOwner.pauseBgm();
  visibility(false);
  let resolvePaint;
  f.context.renderer.render = () => new Promise(resolve => { resolvePaint = resolve; });
  const oldRender = f.run('drawTitle(request)');
  const playsAtStart = f.calls.filter(call => call.op === 'play').length;
  visibility(true);
  f.context.audioOwner.pauseBgm();
  visibility(false);
  resolvePaint('painted');
  await oldRender;
  assert.equal(f.players.length, 2, 'completion of the old graphics cannot consume the newer foreground intent');
  assert.equal(f.calls.filter(call => call.op === 'play').length, playsAtStart);
  assert.equal(f.players[1].paused, true);
  f.context.renderer.render = async () => 'painted';
  await f.run('drawTitle(request)');
  await flush();
  assert.equal(f.players.length, 3, 'the following render restarts the released clip');
  assert.equal(f.calls.filter(call => call.op === 'play').length, playsAtStart + 1);
});

test('S16-V01 / S07-02 main-menu foreground resumes held BG08 inside Show and other packs retain foreground recovery', async () => {
  for (const pack of [1, 2, 3, 4, 5, 6]) {
    const f = fixture(pack);
    const visibility = installTitleLifecycle(f, pack === 1 ? 'main' : 'title');
    f.run("ensureTrack('bgm:8', request)");
    await flush();
    visibility(true);
    visibility(false);
    await flush();
    if (pack === 1) {
      // MainFrame_ShowNotify 0x4e280 -> ResumeSound 0x5c3c8 resumes the B95-held
      // player inside Show before the next MenuFrame_Render flush.
      assert.equal(f.calls.filter(call => call.op === 'play').length, 2);
      Object.assign(f.context, {
        appHidden: false, lastTick: 950, TITLE_CADENCE_MS: 50, titleMount: null,
        gameFrame: 12, rankingOverlay: null, exitOverlay: null,
        requestAnimationFrame() {}, processNativeTitleContinue: () => false,
        processNativeTitleDismiss() {},
        paintTitleMenuOverlay: async () => { f.calls.push({ op: 'present' }); return 'painted'; },
        reportError(error) { throw error; },
      });
      f.run(actual('frameLoop'));
      f.run('frameLoop(1000)');
      await flush();
      assert.ok(f.calls.findLastIndex(call => call.op === 'play') < f.calls.findIndex(call => call.op === 'present'));
    }
    assert.equal(f.calls.filter(call => call.op === 'play').length, 2);
    assert.equal(f.context.audioOwner.snapshot().ok, true);
  }
});

// Approved ROP1-B95 (S16-02): MainFrame_HideNotify 0x4e294 -> Stop 0x5c644 ->
// StopBgmSound 0x5c5e4 releases the APK player, while pack 1 hold-pauses and
// resumes the live element in place. When the browser suspends the Web Audio
// graph during hide, the held-resume retry path must still call AudioContext.resume().
test('S16-02 (ROP1-B95): held-resume with retry:true resumes a suspended AudioContext', async () => {
  const f = fixture(1, { webAudio: true });
  const visibility = installTitleLifecycle(f);
  f.run("ensureTrack('bgm:8', request)");
  await flush();
  f.players[0].currentTime = 8.205;
  f.audioCtx.state = 'suspended';
  assert.equal(f.context.audioOwner.pauseBgm({ holdPosition: true }), 'paused-held');
  assert.equal(f.context.audioOwner.startBgm('bgm:8', 'bg-8.ogg', { nativeShow: true }), 'resumed');
  await flush();
  assert.deepEqual(f.ctxCalls, [], 'non-retry resume does not touch the AudioContext');

  f.audioCtx.state = 'suspended';
  visibility(true);
  visibility(false);
  await f.run('drawTitle(request)');
  await flush();
  assert.deepEqual(f.ctxCalls, ['resume']);
  assert.equal(f.audioCtx.state, 'running');
  assert.equal(f.players.length, 1);
  assert.equal(f.players[0].currentTime, 8.205);
  assert.equal(f.context.audioOwner.snapshot().ok, true);
});

// Approved ROP1-B95 (S16-02) + ROP1-B94 (S16-01) + ROP1-B96 (S16-03) + S07-02:
// OptionMenu_OnMsgOpen 0x5a908 installs Null Hide/Show, but MainFrame_ShowNotify
// 0x4e280 unconditionally tail-calls ResumeSound 0x5c3c8 -> AudioBridge.resumeMusic
// 0x3be9c. With B95 holding the paused player and B96 keeping _pBgmClip across
// Options, Show resumes the held BG08 inside visibility(false) at 5.73s, and both
// touch exit (syncTitleDestinationMusic) and keyboard exit (unlockAudio) keep that
// live element playing without reloading from 0:00.
for (const route of ['touch', 'key']) {
  test(`S16-02 / S07-02 (ROP1-B95): hide/show inside title Options resumes held BG08 in Show and keeps it across ${route} exit`, async () => {
    const f = fixture(1, { webAudio: true });
    const noop = () => {};
    const visibility = installTitleLifecycle(f, 'main');
    Object.assign(f.context, {
      secondary: null, secondaryMount: null, secondaryMountSig: null,
      lastTitleSuspended: false, titleMount: null, exitOverlay: null, catalogs: {},
      titlePaintBusy: false, titlePaintWanted: false,
      LOGICAL_WIDTH: 240, LOGICAL_HEIGHT: 400,
      createMenuOwner, advanceOwner, restampState, createOptionsMenu, optionsKey, optionsTouch,
      sanitizeOptionValues: values => values ?? [5, 0, 0, 3, 0],
      unionEndingBytes: () => [0, 0, 0],
      currentProfileSafe: () => ({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
      liveVmEndingBytes: () => [0, 0, 0],
      ensureSecondaryLayer: () => null, focusSecondaryLeaf: noop, focusTitleSelection: noop,
      requestTitlePaint: noop, requestMenuPaint: noop, refreshTitleMount: noop, syncChrome: noop,
      nativeTitleReturnOwnsInput: () => false,
      commitOptionsTransaction: () => ({ ok: true }),
      sfxEnabled: true, setGameFps: noop, textRevealMode: 'basic', previewMenuSound: noop,
      choiceTabAvailable: () => false, secondaryTabIconTo: noop,
      sprites: new Map(),
      buildTitleMenuPlan: () => ({ ops: [] }),
      prepareAndPaintMenu: async () => 'painted',
      resolveTitleArt: async () => ({}),
      nogameNotebookOps: () => [],
      paintMenuPlan: noop,
      paintSecondaryOverlay: async () => ({ status: 'painted', point: f.context.secondaryRenderPoint() }),
      handleTitleIntent: noop, reportError: err => { throw err; },
    });
    f.context.titleMenu = {
      state: { view: 'main', anim: 1 },
      isCurrentPlan: () => true,
      paintIdentity: () => ({}),
      consumePaintIntent: () => null,
      commitPaint: () => f.context.titleMenu.state,
    };
    f.run([
      'isOptionsAudioHeld', 'sanitizeOptionValues', 'openSecondary', 'closeSecondary',
      'secondaryKeyCode', 'secondaryKey', 'secondaryTouchAt', 'secondaryRenderPoint',
      'stageAcceptedOptionsTouch', 'commitSecondaryRenderPoint', 'runOptionIntents',
      'runSecondaryEffect', 'secondaryOptionsCommit', 'syncTitleDestinationMusic',
      'paintTitleMenuOverlay',
    ].map(actual).join('\n'));

    f.run("ensureTrack('bgm:8', request)");
    await flush();
    f.players[0].currentTime = 5.73;
    assert.equal(f.run("openSecondary('options', { phase: 'nogame' })"), true);
    assert.equal(f.context.isOptionsAudioHeld(), true);
    assert.equal(f.players[0].paused, false);

    f.audioCtx.state = 'suspended';
    f.calls.length = 0;
    visibility(true);
    assert.equal(f.players[0].paused, true);
    visibility(false);
    await flush();
    assert.equal(f.players[0].paused, false, 'MainFrame_ShowNotify -> ResumeSound resumes held BG08 inside Show');
    assert.equal(f.players[0].currentTime, 5.73);
    assert.deepEqual(f.ctxCalls, ['resume']);
    assert.equal(f.audioCtx.state, 'running');
    assert.deepEqual(f.calls.map(c => c.op), ['stop', 'play']);
    f.calls.length = 0;

    if (route === 'touch') {
      f.context.secondaryTouchAt(230, 390);
      assert.equal(await f.context.paintTitleMenuOverlay(f.context.request), 'painted');
      await flush();
    } else {
      f.context.secondaryKey('cancel');
      await flush();
    }
    assert.equal(f.context.secondary, null);
    assert.equal(f.players.length, 1, 'live resumed BG08 element stays kept across Options exit (ROP1-B94)');
    assert.equal(f.players[0].removed, false);
    assert.equal(f.players[0].paused, false);
    assert.equal(f.players[0].currentTime, 5.73);
    assert.deepEqual(f.calls.map(c => c.op), route === 'touch' ? ['present'] : []);
    assert.equal(f.context.audioOwner.snapshot().ok, true);
    assert.equal(f.context.audioOwner.snapshot().held, undefined);
  });
}

// Approved ROP1-B96 (S16-03): OptionMenu_OnMsgOpen 0x5a930 freed BGM in the APK so
// OptionMenu_keyLR 0x5afd4 -> OptionMenu_SetValue 0x5af54 -> SM_SetVolume 0x5c4dc only
// updated effects while PlayBgmSound 0x5c6fc -> SetBgmVolume 0x5c4e0 applied the stored
// level on reload. With B96 keeping the live clip across title and in-game Options,
// changing the Sound row to OFF (0) must mute the kept BGM element immediately and keep
// it at gain 0 after leaving Options.
for (const webAudio of [true, false]) {
  test(`S16-03 (ROP1-B96): Sound OFF inside title Options mutes kept BG08 (${webAudio ? 'GainNode' : 'element'})`, async () => {
    const f = fixture(1, { webAudio });
    const noop = () => {};
    installTitleLifecycle(f, 'main');
    let savedOptions = [5, 0, 0, 3, 0];
    Object.assign(f.context, {
      secondary: null, secondaryMount: null, secondaryMountSig: null,
      lastTitleSuspended: false, titleMount: null, exitOverlay: null, catalogs: {},
      titlePaintBusy: false, titlePaintWanted: false, lastPanelSig: null,
      LOGICAL_WIDTH: 240, LOGICAL_HEIGHT: 400,
      createMenuOwner, advanceOwner, restampState, createOptionsMenu, optionsKey, optionsTouch,
      sanitizeOptionValues: values => values ?? [5, 0, 0, 3, 0],
      unionEndingBytes: () => [0, 0, 0],
      currentProfileSafe: () => ({ options: [...savedOptions], endings: [0, 0, 0] }),
      liveVmEndingBytes: () => [0, 0, 0],
      ensureSecondaryLayer: () => null, focusSecondaryLeaf: noop, focusTitleSelection: noop,
      requestTitlePaint: noop, requestMenuPaint: noop, refreshTitleMount: noop, syncChrome: noop,
      nativeTitleReturnOwnsInput: () => false,
      commitOptionsTransaction: options => {
        savedOptions = [...options];
        f.context.audioOwner.setVolume(options[0]);
        return { ok: true };
      },
      sfxEnabled: true, setGameFps: noop, textRevealMode: 'basic', previewMenuSound: noop,
      choiceTabAvailable: () => false, secondaryTabIconTo: noop,
      nativeMenu: { isOpen: () => false },
    });
    f.run([
      'volumeLevelFromPercent', 'isOptionsAudioHeld', 'sanitizeOptionValues',
      'openSecondary', 'closeSecondary', 'secondaryKeyCode', 'secondaryKey',
      'runOptionIntents', 'runSecondaryEffect', 'secondaryOptionsCommit',
    ].map(actual).join('\n'));

    f.run("ensureTrack('bgm:8', request)");
    await flush();
    f.players[0].currentTime = 4.2;
    const gainOf = () => (webAudio ? f.gains[0].gain.value : f.players[0].volume);
    assert.equal(gainOf(), 1);
    assert.equal(f.run("openSecondary('options', { phase: 'nogame' })"), true);
    assert.equal(f.players.length, 1);

    f.context.secondaryKey('left');
    assert.equal(f.context.secondary.leaf.values[0], 0);
    assert.equal(gainOf(), 0, 'Sound OFF mutes the kept BG08 clip inside Options');
    f.context.secondaryKey('right');
    assert.equal(f.context.secondary.leaf.values[0], 5);
    assert.equal(gainOf(), 1, 'restoring Sound ON un-mutes the kept BG08 clip');
    f.context.secondaryKey('left');
    assert.equal(f.context.secondary.leaf.values[0], 0);
    assert.equal(gainOf(), 0);

    // Approved ROP1-B104 (S15-01, round 9): cancel restores entry Sound ON (5); OK keeps Sound OFF (0).
    f.context.secondaryKey('cancel');
    await flush();
    assert.equal(f.context.secondary, null);
    assert.equal(gainOf(), 1, 'cancel restores kept BG08 clip gain to entry Sound ON');

    assert.equal(f.run("openSecondary('options', { phase: 'nogame' })"), true);
    f.context.secondaryKey('left');
    assert.equal(gainOf(), 0);
    f.context.secondaryKey('confirm');
    await flush();
    assert.equal(f.context.secondary, null);
    assert.equal(f.players.length, 1, 'kept BG08 clip is not recreated on Options exit');
    assert.equal(f.players[0].currentTime, 4.2);
    assert.equal(gainOf(), 0, 'kept BG08 clip remains muted back on the main menu');
  });
}

test('S16-03 (ROP1-B96): Sound OFF inside in-game notebook Options mutes kept room BGM', async () => {
  const f = fixture(1, { webAudio: true });
  const noop = () => {};
  let menuOpen = true;
  Object.assign(f.context, {
    screen: 'game', secondary: null, secondaryMount: null, secondaryMountSig: null,
    lastTitleSuspended: false, titleMount: null, exitOverlay: null, catalogs: {},
    lastPanelSig: null,
    createMenuOwner, advanceOwner, restampState, createOptionsMenu, optionsKey, optionsTouch,
    secondarySourceIngame: () => ({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
    ensureSecondaryLayer: () => null, focusSecondaryLeaf: noop, focusTitleSelection: noop,
    requestTitlePaint: noop, requestMenuPaint: noop, refreshTitleMount: noop, syncChrome: noop,
    nativeTitleReturnOwnsInput: () => false,
    commitOptionsTransaction: options => {
      f.context.audioOwner.setVolume(options[0]);
      return { ok: true };
    },
    sfxEnabled: true, setGameFps: noop, textRevealMode: 'basic', previewMenuSound: noop,
    choiceTabAvailable: () => false, secondaryTabIconTo: noop,
    nativeMenu: { isOpen: () => menuOpen, close: () => { menuOpen = false; } },
  });
  f.run([
    'volumeLevelFromPercent', 'isOptionsAudioHeld', 'openSecondary', 'closeSecondary',
    'secondaryKeyCode', 'secondaryKey', 'runOptionIntents', 'runSecondaryEffect',
    'secondaryOptionsCommit',
  ].map(actual).join('\n'));

  f.context.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:3' });
  f.run("ensureTrack('bgm:3', request, { nativeMapLoad: true })");
  await flush();
  f.players[0].currentTime = 7.5;
  assert.equal(f.gains[0].gain.value, 1);

  assert.equal(f.run("openSecondary('options', { phase: 'ingame' })"), true);
  f.context.secondaryKey('left');
  assert.equal(f.context.secondary.leaf.values[0], 0);
  assert.equal(f.gains[0].gain.value, 0, 'Sound OFF mutes kept room BGM immediately');

  f.context.secondaryKey('right');
  assert.equal(f.context.secondary.leaf.values[0], 5);
  assert.equal(f.gains[0].gain.value, 1, 'restoring Sound ON un-mutes kept room BGM');
  f.context.secondaryKey('left');
  assert.equal(f.gains[0].gain.value, 0);

  // Approved ROP1-B104 (S15-01, round 9): cancel restores entry Sound ON (5); OK keeps Sound OFF (0).
  f.context.secondaryKey('cancel');
  await flush();
  assert.equal(f.context.secondary, null);
  assert.equal(f.gains[0].gain.value, 1, 'cancel restores kept room BGM gain to entry Sound ON');

  assert.equal(f.run("openSecondary('options', { phase: 'ingame' })"), true);
  f.context.secondaryKey('left');
  assert.equal(f.gains[0].gain.value, 0);
  f.context.secondaryKey('confirm');
  await flush();
  assert.equal(f.context.secondary, null);
  assert.equal(f.players.length, 1);
  assert.equal(f.players[0].currentTime, 7.5);
  assert.equal(f.gains[0].gain.value, 0, 'kept room BGM stays at gain 0 after Options closes');
});
