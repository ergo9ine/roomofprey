// S16-01: the web-shell sound toggle (M / the ?inspect=1 sound button) must
// not silence the title music while a title sub-view is open.
//
// Native ground truth (libroomofprey1.arm32):
//  - MenuFrame_SetElementFunc 0x51ee4 loads and plays BG08 on every install:
//    0x51f24 mov r0,#8; 0x51f28 bl SM_loadBgSoundClip; 0x51f2c mov r0,#1;
//    0x51f30 bl SM_PlayBg.
//  - No title sub-view owner stops or frees it: NewGame_SetElementFunc
//    0x59ed4 and NewGameSub_SetElementFunc 0x59554 install MainFrame_Null
//    without a sound call; KeywordMenu_OnMsgOpen 0x4cec4 (ending list) and
//    KeywordDscMenu_OnMsgOpen 0x4bd44 (ending detail) reach no SM_* function.
//  - The APK has no mute at all, so BG08 keeps playing in every title view.
//
// The port's shell mute releases the player (audioOwner.setMuted) and the
// unmute asks desiredTrackKey() which track to restart. titleTrackKeyForView
// is the production owner of that choice, so these tests drive the real
// toggleSoundMuted -> unlockAudio -> ensureTrack path.
import test from 'node:test';
import assert from 'node:assert/strict';
import { titleHost, secondaryHost, flush } from './helpers/s07-title-bgm-hold.js';

function hostFor(view) {
  const h = titleHost('new', { menuOptions: view === 'ending-detail' ? { endings: [0] } : {} });
  assert.equal(h.menu.state.view, 'new', 'fixture starts in the 게임시작 sub-menu');
  if (view === 'new') return h;
  if (view === 'confirm') h.menu.pressKey('ok');
  if (view === 'delete-notice') {
    h.menu.pressKey('ok');
    h.menu.showDeleteNotice('삭제 완료');
  }
  if (view === 'endings' || view === 'ending-detail') {
    h.menu.pressKey('down');
    h.menu.pressKey('down');
    h.menu.pressKey('ok');
    if (view === 'ending-detail') h.menu.pressKey('ok');
  }
  assert.equal(h.menu.state.view, view);
  return h;
}

const VIEWS = ['new', 'confirm', 'delete-notice', 'endings', 'ending-detail'];

for (const view of VIEWS) {
  test(`S16-01: unmute inside title view '${view}' restarts BG08`, async () => {
    const h = hostFor(view);
    h.c.ensureTrack('bgm:8', h.c.request);
    await flush();
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
    assert.equal(h.state.plays.length, 1);
    assert.equal(h.c.desiredTrackKey(), 'bgm:8',
      `${view} is a BGM-owning title view (MenuFrame_SetElementFunc 0x51f24-0x51f30)`);

    assert.equal(h.c.toggleSoundMuted(), true, 'first M mutes and releases the clip');
    assert.equal(h.c.audioOwner.snapshot().bgmKey, null);

    assert.equal(h.c.toggleSoundMuted(), false, 'second M unmutes');
    await flush();
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8',
      `${view}: the native title owner never loses BG08, so unmute must restart it`);
    assert.equal(h.state.plays.length, 2, `${view}: exactly one replacement play`);
    assert.equal(h.state.plays[1].src, h.state.plays[0].src, `${view}: the same BG08 asset restarts`);
  });
}

test('S16-01: unmute on the main menu still restarts BG08', async () => {
  const h = titleHost('main');
  h.c.ensureTrack('bgm:8', h.c.request);
  await flush();
  assert.equal(h.state.plays.length, 1);
  h.c.toggleSoundMuted();
  h.c.toggleSoundMuted();
  await flush();
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
  assert.equal(h.state.plays.length, 2);
});

test('S16-01: Help keeps the bgm-owning choice (MainFrame_Null Show/Hide)', async () => {
  const h = secondaryHost('help');
  assert.equal(h.c.secondary?.kind, 'help');
  h.c.ensureTrack('bgm:8', h.c.request);
  await flush();
  assert.equal(h.state.plays.length, 1);
  h.c.toggleSoundMuted();
  assert.equal(h.c.audioOwner.snapshot().bgmKey, null);
  h.c.toggleSoundMuted();
  await flush();
  assert.equal(h.c.audioOwner.snapshot().bgmKey, 'bgm:8');
  assert.equal(h.state.plays.length, 2);
});

for (const overlay of ['ranking', 'exit']) {
  test(`S16-01: the ${overlay} overlay still owns silence across mute/unmute`, async () => {
    const h = titleHost('main');
    h.c.ensureTrack('bgm:8', h.c.request);
    await flush();
    assert.equal(h.state.plays.length, 1);
    if (overlay === 'ranking') h.c.rankingOverlay = { controller: {}, mount: {}, layer: null };
    else h.c.exitOverlay = { visible: true };
    assert.equal(h.c.desiredTrackKey(), 'stop',
      `NetMenu_OnMsgOpen 0x58708 frees the clip; the exit overlay owns the screen`);
    h.c.toggleSoundMuted();
    h.c.toggleSoundMuted();
    await flush();
    assert.equal(h.state.plays.length, 1, `${overlay}: unmute must not start a title clip`);
    assert.equal(h.c.audioOwner.snapshot().bgmKey, 'stop');
  });
}

test('S16-01: the title Options page keeps its silent hold on unmute', async () => {
  const h = titleHost('main');
  h.c.ensureTrack('bgm:8', h.c.request);
  await flush();
  assert.equal(h.state.plays.length, 1);
  // OptionMenu_OnMsgOpen 0x5a930 frees the BG08 clip; the host holds the
  // options session and re-installs MenuFrame 0x51ee4 only on close.
  h.c.isOptionsAudioHeld = () => true;
  h.c.toggleSoundMuted();
  h.c.toggleSoundMuted();
  await flush();
  assert.equal(h.state.plays.length, 1, 'no generic-gesture restart inside Options');
});
