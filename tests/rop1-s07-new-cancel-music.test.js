import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeTitleMenu, mountNativeTitleMenu } from '../src/ui/native-title-menu.js';
import { hostContext, settle } from './helpers/s07-host.js';
import { menuDocument, button, pointer } from './helpers/s07-dom.js';

function host(packId = 1) {
  const menu = createNativeTitleMenu({ deferNewMenuTouch: packId === 1 });
  menu.skipTitleGate(); menu.pressKey('ok'); menu.pressKey('ok');
  const doc = menuDocument(), layer = doc.createElement('div'), players = [], events = [], plans = [];
  const c = hostContext(['paintTitleMenuOverlay', 'dispatchTitleKey', 'dispatchTitleTouch', 'requestTitlePaint',
    'syncTitleLayer', 'titleSignature', 'refreshTitleMount', 'eventLogicalPoint',
    'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner',
    'ensureTrack', 'desiredTrackKey', 'titleTrackKeyForView', 'syncTitleDestinationMusic', 'unlockAudio'], {
    GAME_PACK: { id: packId }, screen: 'title', request: 7, titleMenu: menu,
    exitOverlay: null, rankingOverlay: null, secondary: null,
    titlePaintBusy: false, titlePaintWanted: false, lastPanelSig: null,
    document: doc, ensureTitleLayer: () => layer, titleMount: null, titleMountSig: null, lastTitleSuspended: false,
    canvas: { getBoundingClientRect: () => layer.getBoundingClientRect() },
    mountNativeTitleMenu, syncChrome() {}, handleTitleIntent() {},
    gate: { isCurrent: token => token === 7 }, nativeTitleDismissOwnsInput: () => false,
    nativeTitleContinueOwnsInput: () => false, pack1InputLive: () => true,
    isOptionsAudioHeld: () => false, notify(error) { throw Error(error); },
    muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: false,
    manifest: {}, bgmAudio: () => ({ src: 'bgm8.ogg' }),
    renderer: { present() { events.push('present'); } }, resolveTitleArt() {},
    buildTitleMenuPlan: state => { plans.push(state.view); return { ...state, ops: [] }; },
    prepareAndPaintMenu: async () => 'painted',
  });
  c.audioOwner = c.createAudioOwner({ noticeSeqOf: () => 0, createPlayer(src) {
    const player = { src, currentTime: 0, paused: true,
      play() { this.paused = false; events.push('play'); return Promise.resolve(); },
      pause() { this.paused = true; }, removeAttribute() { this.src = ''; }, load() {} };
    players.push(player); return player;
  } });
  c.syncTitleLayer();
  return { c, menu, doc, players, events, plans };
}

// NewGame_checkTouchPoint0x59e9c invokes cancel (-16), whose NewGame_KeyPressed
// branch0x5a39c -> MenuFrame_SetElementFunc0x51ee4 reloads8 and SM_PlayBg(1)
// at0x51f24..0x51f30. NewGame_Render0x5a504 still finishes the entered rows,
// before timerCB0x568c4 flushes: both key and touch must order play/present.
for (const input of ['body-key', 'focused-key', 'canvas-point', 'mounted-press']) {
  test(`S07-N01: ${input} cancel restarts clip8 once at its native owner boundary`, async () => {
    const h = host(); h.c.ensureTrack('bgm:8', 7); await settle(); h.players[0].currentTime = 12;
    h.events.length = 0;
    if (input === 'body-key') h.c.dispatchTitleKey('back');
    if (input === 'focused-key') {
      const target = button(h.c.titleMount.element, 'new-0'); target.focus();
      assert.equal(target.fire('keydown', { key: 'Escape' }).defaultPrevented, true);
    }
    if (input === 'canvas-point' || input === 'mounted-press') {
      if (input === 'canvas-point') h.c.dispatchTitleTouch(213, 383);
      else h.c.titleMount.element.fire('pointerdown', pointer(213, 383));
      assert.equal(h.menu.state.view, 'new'); assert.equal(h.players.length, 1);
      await h.c.paintTitleMenuOverlay(7);
      assert.deepEqual(h.plans, ['new'], 'the consuming Render still presents NewGame rows');
    }
    await settle();
    if (input === 'body-key' || input === 'focused-key') await h.c.paintTitleMenuOverlay(7);
    // Approved ROP1-B94 (S16-01): MenuFrame_SetElementFunc 0x51f24 reloads clip 8;
    // a clip that is already playing keeps its position instead of restarting.
    assert.deepEqual(h.events, ['present'], 'a live BG08 is not restarted ahead of the entered frame');
    assert.equal(h.menu.state.view, 'main');
    assert.equal(h.players.length, 1);
    assert.equal(h.players[0].src, 'bgm8.ogg');
    assert.equal(h.players[0].currentTime, 12);
    await h.c.paintTitleMenuOverlay(7);
    assert.equal(h.players.length, 1, 'later main Renders coalesce without another restart');
    h.c.titleMount.unmount();
  });
}

test('S07-N01: pack2 keeps its existing focused cancel audio behavior', async () => {
  const h = host(2); h.c.ensureTrack('bgm:8', 7); await settle();
  const target = button(h.c.titleMount.element, 'new-0'); target.focus(); target.fire('keydown', { key: 'Escape' });
  await settle(); assert.equal(h.menu.state.view, 'main'); assert.equal(h.players.length, 1);
  h.c.titleMount.unmount();
});
