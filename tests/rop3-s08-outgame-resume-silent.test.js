/** S08-15 (ORIGINAL-BUG): out-of-game resume leaves the menu BGM silent.
 *
 *  MainFrame_HideNotify @0x6e5f4 always calls Stop -> StopBgmSound @0x8a3c8 ->
 *  MC_mdaStop @0x8a3e8. The Android side releases the player there
 *  (classes.dex AudioBridge.stopMusic 0x3bf1c: MediaPlayer.stop +
 *  releaseMusicPlayer; resumeMusic 0x3be9c returns -1 when musicPlayer is
 *  null). MainFrame_GameShowNotifySM @0x6e534 returns without SM_PlayBg when
 *  _bInGame == 0 (0x6e544..0x6e54c), so a main-menu Help/Options resume cannot
 *  restart the track the hide stopped. The policy reproduces the APK as is.
 *
 *  In game the same show path runs SM_PlayBg(1) @0x50154 and the port replays
 *  the current scene track from the top. This drives the REAL audio adapter and
 *  reads the caller from app.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createRoP3AudioAdapter } from '../src/ui/rop3/audio.js';

const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function makeAdapter() {
  const players = [];
  const published = {};
  const adapter = createRoP3AudioAdapter({
    publish: (key, value) => { published[key] = value; },
    createPlayer: (src) => {
      const el = { src, paused: false, volume: 1, onended: null, onerror: null, pause() { this.paused = true; }, play() { return Promise.resolve(); } };
      players.push(el);
      return el;
    },
  });
  adapter.mount();
  const base = players.length; // LoadEffectSound @0x8a588 preloads S_EFF_00..32 on mount
  adapter.handle({ type: 'menu', menu: 'main', phase: 'open' }); // main-menu BGM 0
  assert.equal(players.length, base + 1);
  return { adapter, players, published, base };
}

test('an out-of-game show does not restart the track HideNotify released', () => {
  const { adapter, players, published, base } = makeAdapter();
  adapter.suspend();
  assert.equal(adapter.resume({ replayBgm: false }), true);
  assert.equal(players.length, base + 1, 'no new BGM player is created');
  assert.equal(published.rop3AudioBgm, 'silent');
  assert.equal(published.rop3AudioSuspended, '0');
});

test('an in-game show replays the current track from the top', () => {
  const { adapter, players, published, base } = makeAdapter();
  adapter.suspend();
  adapter.resume({ replayBgm: true });
  assert.equal(players.length, base + 2, 'SM_PlayBg(1) starts a fresh player');
  assert.equal(published.rop3AudioBgm, 'bgm:0');
});

test('the pack-3 lifecycle passes _bInGame and callback to the resume arm (CharMenu unconditionally replays per S12-07 / S16-R2-01)', () => {
  assert.ok(appSource.includes('rop3Host.audio.resume({ inGame: rop3GameStarted, callback: showCallback })'),
    'MainFrame_GameShowNotifySM @0x6e534 gates SM_PlayBg on _bInGame; CharMenu selects ShowNotifySM');
});

test('S12-07: returning to collection character list restarts title BGM (CharMenu_OnMsgOpen @0x34064, MainFrame_ShowNotifySM @0x6e560, original bug)', () => {
  const { adapter, players, published, base } = makeAdapter();
  // StartMenu frees BGM clip but leaves _iBgIdx intact
  adapter.handle({ type: 'menu', menu: 'start', phase: 'open' });
  adapter.handle({ type: 'poll' });
  assert.equal(published.rop3AudioBgm, 'silent');

  // Hide the app from CharMenu
  adapter.suspend();
  assert.equal(published.rop3AudioSuspended, '1');

  // Show/resume CharMenu out of game: unconditionally restarts BGM (original bug)
  adapter.resume({ inGame: false, replayBgm: true });
  assert.equal(published.rop3AudioSuspended, '0');

  // Poll 1 reloads the clip
  adapter.handle({ type: 'poll' });
  // Poll 2 plays the reloaded clip
  adapter.handle({ type: 'poll' });
  assert.equal(players.length, base + 2, 'title BGM resurrected on return to CharMenu');
  assert.equal(published.rop3AudioBgm, 'bgm:0');
});
