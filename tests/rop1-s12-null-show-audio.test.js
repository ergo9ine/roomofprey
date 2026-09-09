import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
import { GameSession, GameHaltError } from '../src/game/vm.js';
import { OpeningHaltError } from '../src/game/opening.js';
import { isRoomIdle, unlockedCharacters, openTransferSlot, transferItemTo, inspectItem } from '../src/game/player-actions.js';
import { loadCatalogs, getProfileName } from '../src/resources/catalogs.js';
import { createNativeMenu, resolveMenuAction } from '../src/ui/native-menu.js';
import { createBusyFrame } from '../src/ui/busy-frame.js';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const nodes = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }).body
  .map(n => n.type === 'ExportNamedDeclaration' ? n.declaration : n);
function actual(name) {
  const node = nodes.find(n => n?.id?.name === name || n?.declarations?.some(d => d.id.name === name));
  assert.ok(node, name);
  return source.slice(...node.range);
}
const definitions = ['NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION', 'createAudioGuard',
  'releaseAudioElement', 'mediaErrorOf', 'isAutoplayBlockError', 'createAudioOwner', 'ensureTrack',
  'frameLoop', 'onAppHidden', 'onAppVisible', 'itemMenuOwnsPoint', 'charSelOwnsPoint', 'serviceNativeMapBgm',
  'gameStep', 'runAction', 'runItemMenuEffectAction', 'handleMenuEffect',
  'closeNativeMenu', 'closeSecondary', 'clearMenuDrafts',
  'pack1MinigameTrackKey', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
  'pauseTimerForAppHide', 'resumeTimerAfterAppShow'].map(actual).join('\n');
const lifecycleStart = source.indexOf('  let bgmHiddenLive = false;');
const lifecycleEnd = source.indexOf("  document.addEventListener('visibilitychange'", lifecycleStart);
assert.ok(lifecycleStart > 0 && lifecycleEnd > lifecycleStart);
const lifecycle = '{' + source.slice(lifecycleStart, lifecycleEnd)
  + '\nglobalThis.hideAudio = onAppHidden; globalThis.showAudio = onAppVisible; }';
async function settle() { for (let i = 0; i < 24; i++) await Promise.resolve(); }
function assertFlushedBeforePlay(trace) {
  const flush = trace.lastIndexOf('flush'), play = trace.lastIndexOf('play');
  assert.ok(flush >= 0 && play > flush, JSON.stringify(trace));
}
function observeHelpFrameTails(h) {
  const checker = h.c.serviceNativeMapBgm;
  h.c.serviceNativeMapBgm = (...args) => { h.trace.push('checker'); return checker(...args); };
}

async function fixture(kind = 'profile', packId = 1, playDelay = 0, nativeRoom = false) {
  let clock = 1000, finishPaint;
  const trace = [], players = [];
  const isMini = kind === 'mini0' || kind === 'mini2';
  const isGameOver = kind === 'gameover';
  const miniId = isMini ? Number(kind.slice(4)) : null;
  const secondary = kind === 'transfer' || isGameOver || isMini ? null : kind === 'help'
    ? { kind: 'help', phase: 'ingame', detail: null }
    : { kind: kind === 'keyword' ? 'keyword' : 'char',
      phase: 'ingame', detail: kind === 'list' ? null : {} };
  const session = { gamePack: { id: packId }, wait: isMini ? 'minigame' : isGameOver ? 'gameover' : null };
  const mg = isMini ? { id: miniId } : null;
  const isMenuOpen = () => !isMini && !isGameOver;
  const c = vm.createContext({
    GAME_PACK: { id: packId }, screen: 'game', request: 1,
    session, lastSnap: { wait: null },
    secondary, transferDraft: kind === 'transfer' ? {} : null,
    nativeMenu: { isOpen: isMenuOpen, snapshot: () => ({ open: isMenuOpen(), tab: kind === 'transfer' ? 0 : 1, leaf: true }) },
    menuPaintIdentity: { epoch: 1, rev: 1, seq: 1 },
    appHidden: false, paused: false, halt: false, mg, pack1HostBoundary: null,
    lastTick: 1000, lastMenuTick: 1000, lastQuickRetry: 0, menuTickCount: 0,
    lastPlaytimeTick: 1000, playtimeMs: 0, retainedNativePlaytimePaused: true,
    retainedNativePlaytimeAnchor: 1000,
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    pendingAppTimerResume: null, pendingCheckpointPlaytimeResume: null,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    pendingNativeTitleReturn: null,
    gameFrame: 0, gameTickMs: 55, MENU_CADENCE_MS: 50, quickSaveState: null,
    Date: { now: () => clock }, gameTouchClock: () => clock, requestAnimationFrame() {},
    gate: { isCurrent: token => token === c.request }, paintOwner: { busy: () => false },
    minimapController: { isOpen: () => false }, processNativeTitleReturn: () => false,
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    revalidateMenuOwnership() {},
    isOptionsAudioHeld: () => false, desiredTrackKey: () => 'bgm:2',
    muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: false,
    manifest: {}, bgmAudio: () => ({ src: 'bg-2.ogg' }),
    notify(message) { throw new Error(message); }, reportError(error) { throw error; },
    renderGame() {
      trace.push('render');
      return new Promise(resolve => { finishPaint = status => {
        if (status === 'painted') {
          trace.push('flush');
          if (c.nativeMenu.isOpen()) c.menuPaintIdentity.seq++;
        }
        resolve(status);
      }; });
    },
  });
  vm.runInContext(definitions, c);
  vm.runInContext(lifecycle, c);
  c.audioOwner = c.createAudioOwner({ nativeSoundPool: packId === 1, createPlayer(src) {
    const player = { src, currentTime: 0, readyState: 4,
      play() { trace.push('play'); clock += playDelay; return Promise.resolve(); }, pause() { trace.push('pause'); },
      removeAttribute() {}, load() {},
    };
    players.push(player); return player;
  } });
  if (nativeRoom) c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  c.ensureTrack('bgm:2', 1, { nativeMapLoad: nativeRoom }); await settle();
  assert.deepEqual(trace, ['play']);
  players[0].currentTime = 12;
  trace.length = 0;
  return { c, trace, players,
    hide() { c.hideAudio(); c.onAppHidden(); },
    show(time = 2000) {
      clock = time;
      c.showAudio();
      c.onAppVisible();
      if (c.pack1FrameDelivery) c.pack1FrameDelivery.retry();
    },
    frame(time) { clock = time; c.frameLoop(time); },
    async finish(status = 'painted') { finishPaint(status); await settle(); },
  };
}

// CharInfoMenu_OnMsgOpen 0x2f574..0x2f598, KeywordDscMenu_OnMsgOpen
// 0x4bd7c..0x4bda0, CharSelMenu_OnMsgOpen 0x2fb18..0x2fb40 install Null
// ShowNotify. MainFrame_ShowNotify 0x4e234..0x4e280 tail-calls ResumeSound 0x5c3c8.
// Under Approved ROP1-B95, the retained player resumes inside ShowNotify.
for (const kind of ['profile', 'keyword', 'transfer']) {
  test(`S12-R2-04 ${kind}: MainFrame_ShowNotify resumes retained player inside Show`, async () => {
    const h = await fixture(kind);
    h.hide(); h.show(); await settle();
    assert.equal(h.trace.includes('play'), true, 'MainFrame_ShowNotify 0x4e280 ResumeSound resumes retained clip');
    assert.equal(h.players.at(-1).currentTime, 12);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030);
    h.c.ensureTrack('bgm:2', 1, { retry: true });
    assert.equal(h.trace.filter(op => op === 'play').length, 1, 'incidental retries do not duplicate resumed clip');
    h.frame(2020); assert.equal(h.trace.includes('render'), false);
    h.frame(2030); assert.equal(h.trace.at(-1), 'render');
    await h.finish();
    assert.equal(h.players.at(-1).currentTime, 12);
    h.frame(2080); await h.finish();
    assert.equal(h.trace.filter(op => op === 'play').length, 1);
  });
}

// HelpMenu_OnMsgOpen 0x49bbc loads GOT slot 0x767f8 (=0x4d974
// MainFrame_Null); 0x49bd4/0x49bd8 store it as Hide/Show for
// MainFrame_ElementAt 0x4da70, so the in-game Help owner has a Null
// ShowNotify like the detail leaves above. MainFrame_ShowNotify
// 0x4e25c..0x4e280 calls that Null Show, arms the timer, then
// ResumeSound 0x5c3c8. Under Approved ROP1-B95, the retained player
// resumes inside ShowNotify.
test('S08-R3-01 in-game Help: MainFrame_ShowNotify resumes retained player inside Show', async () => {
  const h = await fixture('help', 1, 0, true);
  observeHelpFrameTails(h);
  h.hide(); h.show(); await settle();
  assert.equal(h.trace.includes('play'), true, 'MainFrame_ShowNotify 0x4e280 ResumeSound resumes retained clip');
  assert.equal(h.players.at(-1).currentTime, 12);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030);
  h.c.ensureTrack('bgm:2', 1, { retry: true });
  assert.equal(h.trace.filter(op => op === 'play').length, 1, 'incidental retries do not duplicate resumed clip');
  h.frame(2020); assert.equal(h.trace.includes('render'), false);
  h.frame(2030); assert.equal(h.trace.at(-1), 'render');
  await h.finish();
  assert.equal(h.players.at(-1).currentTime, 12);
  assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
  for (const time of [2080, 2130, 2180, 2230]) { h.frame(time); await h.finish(); }
  assert.equal(h.c.menuTickCount, 5, 'Help keeps its Null Process and advances five menu frames');
  assert.equal(h.trace.filter(op => op === 'checker').length, 5);
  assert.equal(h.trace.filter(op => op === 'play').length, 1);
  assert.equal(h.players.length, 1, 'the retained player is reused');
});

// INT-15-A01: res_freeBGMSound 0x5c62c calls StopBgmSound (currentIndex
// becomes255 at0x5c618), then FreeBGMSound0x5c568 clears the clip handle.
// Help's Null Show0x49bbc..0x49bd8 cannot reserve another clip. Both checker
// paths return on255 at0x5ca70..0x5ca78 and0x5ca94..0x5caa0, even after
// timerCB's resumed Process/Render/flush/checker0x56894..0x568c8 repeats.
test('INT-15-A01 in-game Help: a clip freed before Hide/Show stays absent across five resumed tails', async () => {
  const h = await fixture('help', 1, 0, true);
  observeHelpFrameTails(h);
  // The room retains its selected BGM index while releaseMap frees the
  // current clip: the production owner represents currentIndex255 as released.
  h.c.audioOwner.markRoomTransition({ nativePack1: true, inherit: true });
  assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'released');
  assert.equal(h.c.audioOwner.snapshot().nativeRoomKey, 'bgm:2');
  h.trace.length = 0;
  const created = h.c.audioOwner.snapshot().created;
  function assertAbsent() {
    assert.equal(h.trace.includes('play'), false);
    assert.equal(h.players.length, 1, 'a null player must not be reconstructed');
    assert.equal(h.c.audioOwner.snapshot().created, created);
    assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'released');
  }
  h.hide(); assertAbsent();
  h.show(); await settle(); assertAbsent();
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030);
  h.frame(2020); assert.deepEqual(h.trace, []);
  for (const time of [2030, 2080, 2130, 2180, 2230]) {
    const processed = h.c.menuTickCount;
    h.frame(time); assertAbsent();
    assert.equal(h.c.menuTickCount, processed + 1, 'the resumed Help frame passes its Null Process');
    assert.equal(h.trace.at(-1), 'render');
    await h.finish(); assertAbsent();
    assert.equal(h.trace.at(-1), 'checker');
  }
  assert.deepEqual(h.trace, Array.from({ length: 5 }, () => ['render', 'flush', 'checker']).flat());
});

test('S12-R2-04 stale or failed notebook paint cannot consume the deferred restart', async () => {
  const h = await fixture(); h.hide(); h.show(); await settle();
  assert.equal(h.trace.includes('play'), true);
  h.frame(2030);
  await h.finish('failed');
  assert.equal(h.trace.filter(op => op === 'play').length, 1);
  h.frame(2080); await h.finish();
  assert.equal(h.trace.filter(op => op === 'play').length, 1);
});

test('S12-R2-04 a newer hide/show waits for its own resumed frame', async () => {
  const h = await fixture(); h.hide(); h.show(); await settle();
  assert.equal(h.trace.filter(op => op === 'play').length, 1);
  h.frame(2030); await h.finish();
  h.hide(); h.show(2040); await settle();
  assert.equal(h.trace.filter(op => op === 'play').length, 2);
  h.frame(2080); await h.finish();
  assert.equal(h.trace.filter(op => op === 'play').length, 2);
});

test('S12-R2-04 a released clip cancelled before paint does not revive on a late frame', async () => {
  for (const cancel of [h => h.c.audioOwner.stopBgm(), h => { h.c.request++; }]) {
    const h = await fixture('profile', 1, 0, true);
    h.c.audioOwner.markRoomTransition({ nativePack1: true, inherit: true });
    h.hide(); h.show();
    assert.equal(h.trace.includes('play'), false);
    h.frame(2030);
    cancel(h); await h.finish();
    assert.equal(h.trace.includes('play'), false);
  }
});

test('S12-R2-04 ordinary list ShowNotify and other packs keep immediate recovery', async () => {
  for (const [kind, pack] of [['list', 1], ['profile', 2], ['help', 2]]) {
    const h = await fixture(kind, pack); h.hide(); h.show(); await settle();
    assert.equal(h.trace.filter(op => op === 'play').length, 1);
  }
});

test('S12-R2-04 MainFrame_ShowNotify arms T+30 timer before common ResumeSound', async () => {
  // MainFrame_ShowNotify: 0x4e264 MyTimer_setTimer before 0x4e280 ResumeSound.
  // With Show at 2000 and playDelay 40, audio completes at 2040; native deadline remains 2030.
  const h = await fixture('profile', 1, 40);
  h.hide(); h.show(); await settle();
  assert.equal(h.trace.includes('play'), true);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030, 'audio completes 2040; native deadline 2030');
  h.frame(2040); await h.finish();
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 2090);
});

test('S16-03 delayed retained-player resume preserves pre-resume deadline', async () => {
  // Real MainFrame_ShowNotify: 0x4e264 MyTimer_setTimer before 0x4e280 ResumeSound.
  // With playDelay 40 and real busy-frame delivery, Show at 2000 pre-arms
  // deadline 2030 and returns without waiting; the resume settles at 2040.
  const h = await fixture('profile', 1, 40);
  h.c.pack1FrameDelivery = createBusyFrame();
  h.hide();
  h.show(2000);
  h.c.pack1FrameDelivery.retry();
  await settle();
  assert.equal(h.trace.includes('play'), true);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030,
    'Null Show must arm at 2000 before common ResumeSound, rather than at 2040 after it');
  assert.equal(h.c.pack1FrameDelivery.busy, false);
});

// GameOver_SetElementFunc 0x3e57c installs MainFrame_Null (0x4d974) as ShowNotify
// (6th MainFrame_ElementAt 0x4da70 argument via GOT slot 0x148 -> 0x767f8).
// MainFrame_ShowNotify 0x4e234: 0x4e260 calls Null Show, 0x4e264 MyTimer_setTimer
// arms T+30 before 0x4e280 ResumeSound. S21-01: a Null Show installs no
// SM_PlayBg, and Hide released the player (MainFrame_HideNotify 0x4e2e0 ->
// Stop 0x5c644 -> StopBgmSound 0x5c5e4), so ResumeSound returns -1
// (AudioBridge.resumeMusic 0x3be9c) and Show returns immediately instead of
// parking behind the B95 held resume's asynchronous settlement.
test('S16-R12-V02 GameOver Null Show arms pre-ResumeSound deadline 2030 and completes without waiting for it', async () => {
  const h = await fixture('gameover', 1, 40);
  h.c.pack1FrameDelivery = createBusyFrame();
  h.hide();
  h.show(2000);
  assert.equal(h.c.frameLoop.nativeTimer?.deadline, 2030,
    'GameOver Null Show must pre-reserve deadline 2030 before common ResumeSound');
  assert.equal(h.c.pack1FrameDelivery.busy, false,
    'a Null Show returns immediately; the held resume settles asynchronously');
  h.c.pack1FrameDelivery.retry();
  await settle();
  assert.equal(h.trace.includes('play'), true);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030,
    'GameOver Null Show must preserve pre-resume deadline 2030 after audio settlement');
  assert.equal(h.c.pack1FrameDelivery.busy, false);
});

// MiniGame_ShowNotify 0x53b08: mini0 and mini2 do not call SM_PlayBg (0x53b24/40).
// MainFrame_ShowNotify 0x4e264 arms T+30 before common ResumeSound 0x4e280.
// S21-01: with no SM_PlayBg in Show and the player released by Hide,
// ResumeSound returns -1 (AudioBridge.resumeMusic 0x3be9c), so Show returns
// immediately instead of parking behind the B95 held resume's settlement.
for (const mini of ['mini0', 'mini2']) {
  test(`S16-R12-V03 ${mini} arms pre-ResumeSound deadline 2030 and survives production resumeTimerAfterAppShow`, async () => {
    const h = await fixture(mini, 1, 40);
    h.c.pack1FrameDelivery = createBusyFrame();
    h.hide();
    h.show(2000);
    assert.equal(h.c.frameLoop.nativeTimer?.deadline, 2030,
      `${mini} must pre-reserve deadline 2030 before common ResumeSound`);
    assert.equal(h.c.pack1FrameDelivery.busy, false,
      'a Null-audio Show returns immediately; the held resume settles asynchronously');
    h.c.pack1FrameDelivery.retry();
    await settle();
    assert.equal(h.trace.includes('play'), true);
    assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030,
      `${mini} deadline 2030 must survive production resumeTimerAfterAppShow`);
    assert.equal(h.c.pack1FrameDelivery.busy, false);
  });
}

test('S16-R12-V03 repeated lifecycle delivery replaces pre-resume reservation without helper overwrite', async () => {
  const h = await fixture('profile', 1, 40);
  h.c.pack1FrameDelivery = createBusyFrame();
  h.hide();
  h.show(2000);
  h.c.pack1FrameDelivery.retry();
  await settle();
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030);

  h.hide();
  h.show(3000);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 3030,
    'second Show at 3000 must replace reservation with 3030');
  h.c.pack1FrameDelivery.retry();
  await settle();
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 3030,
    'second Show must preserve 3030 after audio settlement through resumeTimerAfterAppShow');
  assert.equal(h.c.pack1FrameDelivery.busy, false);
});

test('INT-13 notebook recovery keeps distinct wall-clock callback, completion and arm samples', async () => {
  // timerCB 0x5687c samples callback start;
  // MyTimer_setTimerAfterPaint 0x56780 samples completion, then
  // MC_knlSetTimer 0x62104 independently samples the absolute arm time.
  const h = await fixture(); h.hide(); h.show(); await settle();
  // Approved ROP1-B66 (S18-02): currentTime 0x690b8 is read through the single
  // pack-1 frame clock, so poll/playtime/callback/completion/arm are the five
  // monotonic samples. The poll and playtime reads precede timerCB.
  const samples = [2030, 2031, 2037, 2050, 2055];
  h.c.gameTouchClock = () => {
    assert.ok(samples.length, 'unexpected frame-clock sample');
    return samples.shift();
  };
  h.frame(2030); await h.finish();
  assert.deepEqual(samples, []);
  // Approved ROP1-B19 / ROP1-B68 / ROP1-B79: open notebook keeps its 50ms menu period (GMenuFrame_Initialize 0x3b260 -> 0x56760).
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 2055 + (50 - (2050 - 2037)));
});

test('INT-13 the room BGM tail and notebook render hold recover the same retained clip once', async () => {
  const h = await fixture('profile', 1, 0, true);
  const service = h.c.serviceNativeMapBgm;
  h.c.serviceNativeMapBgm = (...args) => { h.trace.push('bgm-tail'); return service(...args); };
  h.hide(); h.show(); await settle();
  assert.equal(h.trace.filter(op => op === 'play').length, 1);
  h.frame(2030); await h.finish();
  assert.ok(h.trace.indexOf('bgm-tail') > h.trace.indexOf('flush'));
  assert.equal(h.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(h.trace.filter(op => op === 'play').length, 1);
  h.frame(2080); await h.finish();
  assert.equal(h.trace.filter(op => op === 'bgm-tail').length, 2);
  assert.equal(h.trace.filter(op => op === 'play').length, 1);
});

test('INT-13 a busy notebook frame delivers Hide/Show only after its tail and defers the new restart', async () => {
  // nativeLoop 0x65354..0x65374 serializes the complete timerCB
  // Process/Render/flush/CheckPlayBGM transaction (0x56894..0x568d0).
  // S21-02: GameFrame_HideNotify 0x3d768 silences audio at the Hide request
  // (SM_StopSound 0x3d76c first), so 'pause' lands before the flush. The
  // flush itself stays at delivery, and delivered HideNotify never pauses twice.
  const h = await fixture();
  h.c.pack1FrameDelivery = createBusyFrame();
  h.frame(1050);
  assert.equal(h.c.pack1FrameDelivery.busy, true);
  h.hide(); h.show(1070);
  assert.deepEqual(h.trace, ['render', 'pause']);
  await h.finish();
  assert.deepEqual(h.trace, ['render', 'pause', 'flush']);
  assert.equal(h.c.pack1FrameDelivery.busy, false);
  assert.equal(h.c.appHidden, true);
  assert.equal(h.c.pack1FrameDelivery.guestPaused, true);
  h.frame(1080);
  await settle();
  assert.equal(h.c.appHidden, false);
  assert.equal(h.c.pack1FrameDelivery.guestPaused, false);
  assert.deepEqual(h.trace, ['render', 'pause', 'flush', 'play']);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 1110);
  h.frame(1110); await h.finish();
  assert.equal(h.trace.filter(op => op === 'play').length, 1);
});

async function transferFixture() {
  const readAsset = name => JSON.parse(readFileSync(new URL(`../public/assets/${name}.json`, import.meta.url), 'utf8'));
  const session = new GameSession({ mapsJson: readAsset('maps'), spritesJson: readAsset('sprites'), clearCount: 0 });
  function driveIdle() {
    for (let n = 0; n < 30000; n++) {
      const snap = session.snapshot();
      assert.equal(snap.error, null);
      if (isRoomIdle(snap)) return;
      if (snap.wait === 'dialogue') session.advanceDialogue();
      else if (snap.wait === 'popup') session.dismissPopup();
      else { session.didRender(); session.tick(); }
    }
    assert.fail('first-cycle room did not become idle');
  }
  session.startNewGame(); driveIdle();
  session.inspect(2); driveIdle();
  session.inspect(13); driveIdle();
  assert.equal(session.mapId, 0);
  assert.deepEqual(session.snapshot().inventory, [13]);
  session.drainEffects();
  const catalogs = loadCatalogs(readAsset('catalogs'));
  const h = await fixture('transfer', 1, 0, true), { c } = h, noop = () => {};
  Object.assign(c, {
    session, catalogs, lastSnap: session.snapshot(), transferDraft: null, GameHaltError, OpeningHaltError,
    isRoomIdle, openTransferSlot, transferItemTo, inspectItem, getProfileName, resolveMenuAction,
    pack1InputLive: () => !c.appHidden, nativeTitleReturnOwnsInput: () => false,
    hasTypedTerminalPending: () => false, MENU_ACTION_ALLOW: new Set(['transfer']),
    pendingActions: [], armedCombineSlot: null, armedUseSlot: null, useCursorArmed: false,
    lastPanelSig: null, syncChrome: noop, requestMenuPaint: noop,
    menuUiText: (_id, fallback) => fallback,
    notify: message => assert.doesNotMatch(message, /실패:/),
    timerRun: { running: false, remainingMs: 0, minutes: 0 },
    pendingOverviewMenuPoint: null, pendingItemMenuPoint: null, pendingCharSelPoint: null,
    pendingNativeTitleReturn: null, pendingRoomTimerResume: null, pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null, pendingQuickSaveIsCurrent: () => false,
    retainedNativePlaytimeAnchor: 0, menuRepaintWanted: null,
    menuAcquireQueue: [], menuAcquireGen: 0, retireAcquireMount: noop,
    secondaryMount: null, secondaryMountSig: null, ensureSecondaryLayer: () => null,
    renderer: { invalidate: noop }, focusCanvas: noop, tickTimer: noop,
    consumeNativeChoicePoint: noop, processEffects: noop, dialogueKeyOf: () => null,
    lastDialogueKey: null, portraits: { reset: noop }, syncPlacedBank: noop,
    lastMapId: session.mapId, trackKeyFor: () => 'bgm:2',
  });
  c.nativeMenu = createNativeMenu({ isPack1: () => true, getSnapshot: () => session.snapshot(),
    transferDraft: () => c.transferDraft,
    getTransferRecipients: () => unlockedCharacters(session.snapshot(), catalogs) });
  c.nativeMenu.open(0); c.handleMenuEffect(c.nativeMenu.confirm());
  c.nativeMenu.touchSlot(0); c.nativeMenu.touchPopup(3); c.handleMenuEffect(c.nativeMenu.confirm());
  assert.equal(c.charSelOwnsPoint(), true);
  h.trace.length = 0;
  return h;
}

test('S12-R2-04 Show -> recipient OK -> first GameFrame Process restarts before room Render', async () => {
  // CharSelMenu_KeyPressed 0x2fbd8..0x2fc04 -> ItemPopupList_setUseItemMode
  // 0x4b76c installs GameFrame. GameFrame_Process 0x3dd94 checks BGM and
  // 0x3ddb0 plays on firstDraw, BEFORE timerCB Render/flush 0x56898/0x568c4.
  const h = await transferFixture(), { c, trace } = h;
  h.hide(); h.show(); await settle();
  assert.equal(trace.includes('play'), true, 'MainFrame_ShowNotify resumes retained clip in Show');
  const paintSeq = c.menuPaintIdentity.seq;
  c.serviceNativeMapBgm(1, false);
  c.handleMenuEffect(c.nativeMenu.confirm());
  assert.equal(c.nativeMenu.isOpen(), false);
  assert.deepEqual(c.session.snapshot().useData, [13, 0, 1]);
  assert.equal(c.frameLoop.nativeTimer.deadline, 2030, 'return keeps the reserved callback');
  h.frame(2020);
  h.frame(2030);
  assert.equal(trace.filter(op => op === 'play').length, 1);
  assert.equal(c.audioOwner.snapshot().nativeRenderIntent, undefined);
  assert.ok(!c.frameLoop.nativeBgmResume);
  await h.finish();
  for (let n = 1; n < 5; n++) { h.frame(2030 + n * 55); await h.finish(); }
  assert.equal(c.menuPaintIdentity.seq, paintSeq, 'room paints never advance the notebook receipt');
  assert.equal(trace.filter(op => op === 'play').length, 1, 'later frames coalesce the recovered clip');
});
