import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
import { createNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { createBusyFrame } from '../src/ui/busy-frame.js';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const nodes = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }).body
  .map(n => n.type === 'ExportNamedDeclaration' ? n.declaration : n);
function actual(name) {
  const node = nodes.find(n => n?.id?.name === name || n?.declarations?.some(d => d.id.name === name));
  assert.ok(node, name);
  return source.slice(...node.range);
}
const definitions = [
  'NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION', 'createAudioGuard',
  'releaseAudioElement', 'mediaErrorOf', 'isAutoplayBlockError', 'createAudioOwner', 'ensureTrack',
  'frameLoop', 'onAppHidden', 'onAppVisible',
  'pack1MinigameTrackKey', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
  'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
].map(actual).join('\n');
const lifecycleStart = source.indexOf('  let bgmHiddenLive = false;');
const lifecycleEnd = source.indexOf("  document.addEventListener('visibilitychange'", lifecycleStart);
assert.ok(lifecycleStart > 0 && lifecycleEnd > lifecycleStart);
const lifecycle = '{' + source.slice(lifecycleStart, lifecycleEnd)
  + '\nglobalThis.hideAudio = onAppHidden; globalThis.showAudio = onAppVisible; }';
async function settle() { for (let i = 0; i < 24; i++) await Promise.resolve(); }

async function fixture(view = 'endings', playDelay = 80) {
  let clock = 1000;
  const trace = [], players = [];
  const titleMenu = createNativeTitleMenu({ endings: [1] });
  if (view !== 'title') {
    titleMenu.skipTitleGate();
    titleMenu.pressKey('ok'); // main menu
  }
  if (view === 'main') {
    // stay in main
  } else if (view === 'new') {
    titleMenu.pressKey('ok'); // submenu
  } else if (view === 'confirm') {
    titleMenu.pressKey('ok');
    titleMenu.pressKey('ok'); // confirm dialog
  } else if (view === 'endings') {
    titleMenu.pressKey('ok'); // submenu
    titleMenu.pressKey('up'); // ending gallery row
    titleMenu.pressKey('ok'); // endings view
  } else if (view === 'ending-detail') {
    titleMenu.pressKey('ok'); // submenu
    titleMenu.pressKey('up');
    titleMenu.pressKey('ok'); // endings view
    titleMenu.pressKey('right');
    titleMenu.pressKey('ok'); // ending-detail view
  }

  const c = vm.createContext({
    GAME_PACK: { id: 1 }, screen: 'title', request: 1,
    titleMenu,
    session: null, lastSnap: null, mg: null,
    secondary: null,
    appHidden: false, paused: false, halt: false,
    lastTick: 1000,
    lastPlaytimeTick: 1000, playtimeMs: 0, retainedNativePlaytimePaused: true,
    retainedNativePlaytimeAnchor: 1000,
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    pendingAppTimerResume: null, pendingCheckpointPlaytimeResume: null,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null,
    pendingNativeTitleReturn: null,
    processNativeTitleContinue: () => false,
    processNativeTitleDismiss: () => false,
    nativeTitleDismissOwnsInput: () => false,
    titleMount: null,
    rankingOverlay: null,
    exitOverlay: null,
    paintTitleMenuOverlay: async () => 'painted',
    gameFrame: 0, gameTickMs: 50, MENU_CADENCE_MS: 50, TITLE_CADENCE_MS: 50,
    Date: { now: () => clock }, gameTouchClock: () => clock, requestAnimationFrame() {},
    gate: { isCurrent: token => token === c.request },
    isOptionsAudioHeld: () => false,
    desiredTrackKey: () => 'bgm:8',
    muted: false, bgmEnabled: true, playingBgmKey: 'bgm:8', bgmPlayOk: false,
    manifest: {}, bgmAudio: () => ({ src: 'bg-8.ogg' }),
    notify(message) { throw new Error(message); }, reportError(error) { throw error; },
  });
  vm.runInContext(definitions, c);
  vm.runInContext(lifecycle, c);
  c.audioOwner = c.createAudioOwner({ nativeSoundPool: true, createPlayer(src) {
    const player = { src, currentTime: 0, readyState: 4,
      play() {
        trace.push('play');
        return new Promise(resolve => {
          setTimeout(() => {
            clock += playDelay;
            resolve();
          }, 0);
        });
      },
      pause() { trace.push('pause'); },
      removeAttribute() {}, load() {},
    };
    players.push(player); return player;
  } });
  c.ensureTrack('bgm:8', 1);
  await new Promise(resolve => setTimeout(resolve, 10));
  await settle();
  players[0].currentTime = 12;
  trace.length = 0;
  return {
    c, trace, players,
    hide() { c.hideAudio(); c.onAppHidden(); },
    async show(time = 2000) {
      clock = time;
      c.showAudio();
      c.onAppVisible();
      if (c.pack1FrameDelivery) c.pack1FrameDelivery.retry();
      await new Promise(resolve => setTimeout(resolve, 10));
      await settle();
    },
    frame(time) { clock = time; return c.frameLoop(time); },
  };
}

// S21-R13-01: Ending gallery Show reserves the frame timer after its non-Null music callback.
// Native ground truth (libroomofprey1.arm32):
// - NewGame_KeyPressed 0x5a29c: row 2 branches at 0x5a318/0x5a3a4 and calls KeywordMenu_OnMsgOpen(1) at 0x5a3c0.
// - KeywordMenu_OnMsgOpen 0x4cec4: loads MainFrame_ShowNotifySM at 0x4cf24 and installs it at 0x4cf38/0x4cf40.
// - MainFrame_ShowNotifySM 0x4e228: mov r0, #1; b SM_PlayBg (0x5c76c).
// - MainFrame_ShowNotify 0x4e234: 0x4e260 calls owner Show (SM_PlayBg); only after it returns does
//   0x4e264 call MyTimer_setTimer (0x56818), which arms 30ms from its clock sample; common ResumeSound follows at 0x4e280.
test('S21-R13-01 ending gallery Show arms frame timer after SM_PlayBg settlement, not before', async () => {
  const h = await fixture('endings', 80);
  h.c.pack1FrameDelivery = createBusyFrame();
  h.hide();
  await h.show(2000);
  assert.equal(h.trace.includes('play'), true);
  assert.equal(
    h.c.frameLoop.nativeTimer.deadline,
    2110,
    'Ending gallery timer must arm at 2080 + 30 = 2110 after SM_PlayBg settlement, not 2030 before it',
  );
  assert.equal(h.c.pack1FrameDelivery.busy, false);

  // A frame polled before 2110 is not admitted; at 2110 the timer expires and the frame starts
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  h.frame(2030);
  assert.equal(h.c.frameLoop.nativeTimer.busy, false, 'frame at 2030 must not run ahead of 2110 deadline');
  h.frame(2110);
  assert.equal(h.c.frameLoop.nativeTimer.busy, true, 'frame at 2110 deadline runs');
});

// Real Null/TitleFrame owners (TitleFrame_ShowNotify 0x5dd20, MenuFrame_SetElementFunc 0x51ee4,
// NewGame_SetElementFunc 0x59ed4, KeywordDscMenu_OnMsgOpen 0x4bd44) do not play music in ShowNotify.
// MainFrame_ShowNotify 0x4e264 arms T+30 before common ResumeSound 0x4e280 starts the retained clip.
for (const view of ['title', 'main', 'new', 'confirm', 'ending-detail']) {
  test(`S21-R13-01 Null/TitleFrame owner ${view} pre-reserves deadline 2030 before common ResumeSound`, async () => {
    const h = await fixture(view, 80);
    h.c.pack1FrameDelivery = createBusyFrame();
    h.hide();
    await h.show(2000);
    assert.equal(h.trace.includes('play'), true);
    assert.equal(
      h.c.frameLoop.nativeTimer.deadline,
      2030,
      `${view} Null/TitleFrame owner must pre-reserve deadline 2000 + 30 = 2030 before common ResumeSound`,
    );
    assert.equal(h.c.pack1FrameDelivery.busy, false);
  });
}
