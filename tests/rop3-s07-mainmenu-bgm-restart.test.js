/** S07-11: Title-to-main-menu transition restarts BGM 0 instead of coalescing.
 *
 * Native evidence:
 * - MainMenu_OnMsgOpen @ 0x712e0: full open (r0 == 1) calls SM_loadBgSoundClip(0) at 0x71304.
 * - LoadBGMSound @ 0x8a6ec: MC_mdaClipCreate @ 0x8a748 allocates a fresh clip without same-ID check.
 * - LoadFrame_Finalize @ 0x6d7e0: calls MainMenu_OnMsgOpen(1) at 0x6d85c, then SM_PlayBg(1) at 0x6d864.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  advanceRoP3Audio,
  initialRoP3AudioState,
  createRoP3AudioAdapter,
} from '../src/ui/rop3/audio.js';

test('S07-11: advanceRoP3Audio restarts BGM 0 when entering main menu while title BGM 0 is playing', () => {
  const titleState = advanceRoP3Audio(initialRoP3AudioState(), { type: 'title', phase: 'enter' });
  assert.equal(titleState.state.playingBgmIdx, 0, 'title must be playing track 0');

  // Main menu open from active title playback
  const menuStep = advanceRoP3Audio(titleState.state, { type: 'menu', menu: 'main', phase: 'open' });

  // Native LoadFrame_Finalize + MainMenu_OnMsgOpen(1) allocates a fresh clip 0 and starts it:
  // it must NOT coalesce into an empty intent list.
  const playIntent = menuStep.intents.find((i) => i.play === 'bgm');
  assert.ok(playIntent, 'main menu open must produce a play intent for BGM 0 even when title BGM 0 was active');
  assert.equal(playIntent.id, 0);
  assert.equal(playIntent.loop, 1);
});

test('S07-11: Audio adapter creates a fresh player when entering main menu from title', () => {
  const createdPlayers = [];
  function createPlayer(src) {
    const p = {
      src,
      loop: false,
      playCalls: 0,
      pauseCalls: 0,
      play() {
        this.playCalls += 1;
        return Promise.resolve();
      },
      pause() {
        this.pauseCalls += 1;
      },
    };
    createdPlayers.push(p);
    return p;
  }

  const audio = createRoP3AudioAdapter({ createPlayer });
  audio.mount();
  const baseCount = createdPlayers.length;

  // 1. Title enter plays BGM 0
  audio.handle({ type: 'title', phase: 'enter' });
  assert.equal(createdPlayers.length, baseCount + 1, 'title enter must create a BGM player');
  assert.equal(createdPlayers[baseCount].playCalls, 1);

  // 2. Main menu open must restart BGM 0 (fresh clip)
  audio.handle({ type: 'menu', menu: 'main', phase: 'open' });
  assert.ok(createdPlayers.length >= baseCount + 2, 'main menu open must create a fresh player rather than keeping the title BGM player untouched');
  assert.equal(createdPlayers[baseCount + 1].playCalls, 1, 'new player must be played');
});
