import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { hostContext, settle } from './helpers/s07-host.js';

function host(packId = 1) {
  const menu = createNativeTitleMenu(); menu.skipTitleGate(); menu.pressKey('ok'); menu.pressKey('up');
  const players = [], events = [];
  let returnMain;
  const c = hostContext(['openExitOverlay', 'frameLoop', 'nextTickAnchor', 'requestTitlePaint',
    'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner',
    'ensureTrack', 'desiredTrackKey', 'titleTrackKeyForView', 'unlockAudio'], {
    GAME_PACK: { id: packId }, screen: 'title', request: 7, titleMenu: menu,
    exitOverlay: null, rankingOverlay: null, lastPanelSig: null, document: {},
    gate: { isCurrent: token => token === 7 }, closeRankingOverlay() {},
    ensureExitLayer: () => ({ hidden: true, querySelector: () => null }), describeExitPanel: () => ({}),
    mountNativeExitAdapter(_doc, _layer, hooks) {
      returnMain = () => hooks.onIntent({ type: 'return-main', selection: 4, closesTab: false });
      return { unmount() {} };
    },
    syncChrome() {}, focusTitleSelection() {}, notify(error) { throw Error(error); },
    now: 1000, appHidden: false, lastTick: 1000, gameFrame: 12,
    TITLE_CADENCE_MS: 50, titleFrame: 0, TITLE_FRAME_COUNT: 41, titleMount: null,
    requestAnimationFrame() {}, processNativeTitleContinue: () => false, processNativeTitleDismiss() {},
    gameTouchClock: () => c.now, performance: { now: () => c.now },
    Date: { now: () => c.now },
    paintTitleMenuOverlay: async () => {
      if (c.exitOverlay) return 'suspended';
      events.push('render', 'present'); return 'painted';
    }, reportError(error) { throw error; },
    nativeTitleDismissOwnsInput: () => false, isOptionsAudioHeld: () => false,
    muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: false,
    manifest: {}, bgmAudio: () => ({ src: 'bgm8.ogg' }),
  });
  c.audioOwner = c.createAudioOwner({ noticeSeqOf: () => 0, createPlayer(src) {
    const player = { src, currentTime: 0, paused: true,
      play() { this.paused = false; events.push('play'); return Promise.resolve(); },
      pause() { this.paused = true; events.push('pause'); }, removeAttribute() { this.src = ''; }, load() {} };
    players.push(player); return player;
  } });
  const frame = async now => { c.now = now; c.frameLoop(now); await settle(); };
  return { c, menu, players, events, frame, returnMain: () => returnMain() };
}

// MenuFrame_select0x51f80..0x51f88 -> MC_knlExit27. Bridge0x1b8770 sets
// the exit flag read by NativeBridge.frame0x1ab020; DEX0x3ce4c finishes the
// task, onDestroy0x3da50 -> AudioBridge.destroy0x3c26a releases the player.
// The web Return follows MainFrame_ShowNotify0x4e234: timer+30ms, Null Show,
// and timerCB0x568c4 flush followed by CheckPlayBGM0x568c8.
// Approved ROP1-B133 (S21-V01): Show first callback (2021) stays; steady 50ms waits for 2071, not 2062.
test('S07-V01/B133: exit releases title music and suspends Process until the resumed timer', async () => {
  const h = host(); h.c.ensureTrack('bgm:8', 7); await settle();
  h.players[0].currentTime = 12;
  assert.equal(h.c.openExitOverlay(), true);
  assert.equal(h.players[0].paused, true);
  assert.equal(h.players[0].src, '');
  assert.equal(h.c.playingBgmKey, 'stop');
  h.c.unlockAudio(); await h.frame(1041); await h.frame(2000);
  assert.equal(h.players.length, 1);
  assert.equal(h.c.gameFrame, 12, 'exit owns no guest Process/Render callback');
  assert.equal(h.events.includes('present'), false);
  h.returnMain(); await settle();
  assert.equal(h.menu.state.mainSelected, 4);
  assert.equal(h.players.length, 1, 'Null Show cannot play at Return');
  h.c.unlockAudio(); await settle(); assert.equal(h.players.length, 1);
  await h.frame(2020); assert.equal(h.c.gameFrame, 12, 'now+10 == deadline still waits');
  await h.frame(2021); assert.equal(h.c.gameFrame, 13);
  assert.equal(h.players.length, 2);
  assert.equal(h.players[1].currentTime, 0);
  assert.ok(h.events.indexOf('present') < h.events.lastIndexOf('play'));
  await h.frame(2061); assert.equal(h.c.gameFrame, 13);
  await h.frame(2062); assert.equal(h.c.gameFrame, 13, 'B133: deadline-9 waits');
  await h.frame(2071); assert.equal(h.c.gameFrame, 14);
  assert.equal(h.players.length, 2);
});

test('S07-V01: disabled BGM remains silent after Return and its first timer', async () => {
  const h = host(); h.c.bgmEnabled = false;
  h.c.openExitOverlay(); await h.frame(2000); h.returnMain(); await h.frame(2021);
  assert.equal(h.players.length, 0);
});

test('S07-V01: the exit panel freezes the title Process counter even without audio', async () => {
  const h = host(); h.c.openExitOverlay();
  await h.frame(1041); await h.frame(1091);
  assert.equal(h.c.gameFrame, 12);
  assert.deepEqual(h.events, []);
});

test('S07-V01: pack2 retains its existing exit audio and title-timer adapter', async () => {
  const h = host(2); h.c.ensureTrack('bgm:8', 7); await settle();
  h.c.openExitOverlay(); assert.equal(h.players[0].paused, false);
  await h.frame(1050); assert.equal(h.c.titleFrame, 1);
  h.returnMain(); await settle(); assert.equal(h.players.length, 1);
  assert.equal(h.players[0].paused, false);
});
