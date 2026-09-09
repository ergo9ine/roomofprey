/** GAME-PACK 2 (RoP2) app hide/show audio parity — P2A-003 + F-A3.
 *
 * Native words (libroomofprey2.arm32):
 *   hide  GameFrame_HideNotify @0x43158 `bl SM_StopSound @0x714f4`
 *         (word e4 b8 00 eb) -> Stop @0x714f0 -> StopBgmSound @0x71484:
 *         MC_mdaStop @0x7a4c4 on the _pBgmClip single clip + timeBgmInit
 *         + _currentBgmClipIdx := -1. No _pEffectClip access anywhere in
 *         the body (plain `ldr r0,[r3]`, never StopEffectSound's indexed
 *         `ldr r0,[r3,r0,lsl#2]` @0x71454) — ordinary SFX one-shots keep
 *         playing and finish their tail while hidden.
 *   show  GameFrame_ShowNotify @0x43138 `mov r0,#1; bl SM_PlayBg @0x71618`
 *         (+ the element variants GameShowNotifySM @0x5bfe8 / ShowNotifySM
 *         @0x5c014, both `mov r0,#1 -> PlayBg`): SM_PlayBg loads _iBgIdx
 *         (preserved across the stop — StopBgmSound never writes @0xa3b11)
 *         and PlayBgmSound @0x71570 runs MC_mdaPlay @0x7a60c fresh, i.e.
 *         the retained track RESTARTS from offset 0. MainFrame_ShowNotify
 *         @0x5c048 additionally tails to ResumeSound @0x71268, whose only
 *         effect arm is the 126/127 latch (`sub r2,r3,#0x7e; cmp r2,#1`
 *         @0x71298) — outside the valid SFX ids 0..27 — so no ordinary
 *         SFX is ever resumed either.
 *
 * Headless: stub players through ctx.createPlayer, no DOM, no Web Audio.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createRoP2AudioAdapter } from '../src/ui/rop2/host/audio.js';
import { bgmSrc } from '../src/resources/rop2/audio-manifest.js';
import { resolveRoP2InstalledElementOwner } from '../src/ui/rop2/host/index.js';

function stubWorld() {
  const players = [];
  const published = Object.create(null);
  const adapter = createRoP2AudioAdapter({
    publish: (key, value) => { published[key] = String(value); },
    createPlayer: (src) => {
      const el = {
        src,
        loop: false,
        volume: -1,
        currentTime: 0,
        plays: 0,
        pauseCount: 0,
        onended: null,
        onerror: null,
        play() { this.plays += 1; return undefined; },
        pause() { this.pauseCount += 1; },
      };
      players.push(el);
      return el;
    },
  });
  adapter.mount();
  return { adapter, players, published };
}

test('rop2 hide/show P2A-003: suspend stops the BGM but never pauses an in-flight SFX', () => {
  const { adapter, players } = stubWorld();
  adapter.handle({ type: 'map', music: 3 }); // BGM 3 loops
  adapter.handle({ type: 'opcode', opcode: 0x43, operand: 8 }); // scene-0 reachable SFX id 8
  assert.equal(players.length, 2);
  const [bgm, sfx] = players;
  assert.equal(bgm.plays, 1);
  assert.equal(sfx.plays, 1);
  assert.equal(adapter.status().sfxLive, 1);

  assert.equal(adapter.suspend(), true);
  assert.equal(sfx.pauseCount, 0, 'SM_StopSound never touches _pEffectClip: the one-shot is not paused');
  assert.equal(bgm.src, '', 'the looping BGM element is stopped+released (MC_mdaStop leg)');
  assert.equal(bgm.pauseCount >= 1, true, 'the release still halts the BGM voice');
  assert.equal(adapter.status().bgmId, 3, '_iBgIdx survives the stop: the id is retained for replay');
  assert.equal(adapter.status().policy.playingBgmIdx, 3, 'the reducer is untouched (F1 world-freeze stands)');
  assert.equal(adapter.status().suspended, true);

  // The effect finishes its tail WHILE hidden and self-releases (native: no replay arm).
  assert.equal(typeof sfx.onended, 'function', 'the live SFX keeps its ended hook across the hide');
  sfx.onended();
  assert.equal(adapter.status().sfxLive, 0);
  assert.equal(sfx.plays, 1, 'no SFX replay on the hide path');

  assert.equal(adapter.resume(), true);
  assert.equal(sfx.pauseCount, 0, 'show replays BGM only (ResumeSound has no 0..27 arm)');
  assert.equal(sfx.plays, 1, 'the finished one-shot is never replayed');
  adapter.unmount();
});

test('rop2 hide/show F-A3: show fresh-plays the retained BGM from offset 0', () => {
  const { adapter, players } = stubWorld();
  adapter.handle({ type: 'map', music: 3 });
  const bgm = players[0];
  bgm.currentTime = 42; // mid-track position the buggy pause/resume would keep
  assert.equal(bgm.plays, 1);

  assert.equal(adapter.suspend(), true);
  assert.equal(players.length, 1, 'suspend mints no player: stop-and-retain only');
  assert.equal(adapter.status().bgmId, 3);

  assert.equal(adapter.resume({ owner: 'GameFrame' }), true);
  assert.equal(players.length, 2, 'SM_PlayBg(1) replays the retained id through a FRESH player');
  const replay = players[1];
  assert.equal(replay.src, bgmSrc(3), 'the replay is the retained track, not a new selection');
  assert.equal(replay.plays, 1, 'the fresh player starts from offset 0');
  assert.equal(replay.currentTime, 0, 'no mid-track position survives the stop');
  assert.equal(replay.loop, true, 'the replayed BGM still loops (native r0=1)');
  assert.equal(bgm.plays, 1, 'the stopped element is never replayed mid-track');
  assert.equal(adapter.status().suspended, false);
  adapter.unmount();
});

test('rop2 hide/show: silent hide/show replays nothing', () => {
  const { adapter, players } = stubWorld();
  assert.equal(adapter.suspend(), true);
  assert.equal(adapter.resume(), true);
  assert.equal(players.length, 0, 'no retained id means no fresh play (null clip leg)');
  assert.equal(adapter.status().bgmId, null);
  adapter.unmount();
});

test('rop2 S16-12: in-game resume with freed BGM clip re-arms cached BGM 0 and two watchdog checks reload and play it looping', () => {
  // MainFrame_GameShowNotifySM @0x5bfe8 / GameFrame_ShowNotify @0x43138 call SM_PlayBg(1) @0x71618.
  // PlayBgmSound @0x71570 arms playback even when _pBgmClip is NULL (@0x715d0-0x715f4):
  // _bBgmPlaying = 1, _currentBgmClipIdx = cached _iBgIdx (0), _currentEffClipIdx = 1.
  // CheckAndPlayBGM @0x7189c:
  //   check 1: armed + NULL clip branches to 0x71938 -> res_loadBGMSound(0) @0x71880 loads track 0,
  //            and tails to timeBgmInit @0x7123c clearing _bBgmPlaying = 0.
  //   check 2: unarmed + loaded clip branches to 0x718e8 -> PlayBgmSound(0, 1) starts playing loop=1.
  const { adapter, players } = stubWorld();
  adapter.handle({ type: 'title', phase: 'enter' }); // BGM 0 loaded & playing
  assert.equal(players.length, 1);
  assert.equal(adapter.status().bgmId, 0);

  // Shipped scene 0 F31 opcode 66(255) releases BGM clip before route picker
  adapter.handle({ type: 'opcode', opcode: 66, operand: 255 });
  assert.equal(adapter.status().bgmId, null);
  assert.equal(adapter.status().policy.bgmClipLoaded, false);
  assert.equal(adapter.status().policy.loadedBgmIdx, 0, '_iBgIdx cache retained');

  assert.equal(adapter.suspend(), true);
  assert.equal(adapter.status().suspended, true);

  // Resume while in-game (_bInGame != 0) invokes in-game show notification
  assert.equal(adapter.resume({ inGame: true }), true);
  assert.equal(adapter.status().suspended, false);
  assert.equal(adapter.status().policy.bgmPlaybackArmed, true, 'PlayBgmSound @0x715e0 arms playback');
  assert.equal(adapter.status().policy.currentBgmClipIdx, 0, 'PlayBgmSound @0x715ec caches BGM 0');
  assert.equal(adapter.status().policy.currentEffClipIdx, 1, 'PlayBgmSound @0x715f4 sets loop 1');
  assert.equal(adapter.status().bgmId, null, 'no player minted immediately (clip was NULL)');

  // Watchdog check 1: armed + NULL clip reloads track 0
  adapter.handle({ type: 'bgmCheck' });
  assert.equal(adapter.status().policy.bgmClipLoaded, true, 'res_loadBGMSound @0x71880 reloads clip');
  assert.equal(adapter.status().policy.loadedBgmIdx, 0);
  assert.equal(adapter.status().policy.bgmPlaybackArmed, false, 'timeBgmInit @0x7123c clears armed flag');
  assert.equal(adapter.status().bgmId, null, 'still waiting for check 2 to play');

  // Watchdog check 2: unarmed + loaded clip plays track 0 looping
  adapter.handle({ type: 'bgmCheck' });
  assert.equal(adapter.status().bgmId, 0, 'PlayBgmSound @0x71570 plays track 0');
  assert.equal(adapter.status().policy.playingBgmIdx, 0);
  assert.equal(players.length, 2);
  const replayed = players[1];
  assert.equal(replayed.src, bgmSrc(0));
  assert.equal(replayed.loop, true);
  assert.equal(replayed.plays, 1);

  adapter.unmount();
});

test('rop2 S16-12: element owner dispatch: restarting owners re-arm BGM 0, OptMenu stays silent', () => {
  // Native element registration via MainFrame_ElementAt @0x5b980:
  // - EventMgr_OnMsgEvent @0x39bec -> MainFrame_GameShowNotifySM @0x5bfe8 (restarts if _bInGame != 0)
  // - GameMenu_SetElementFunc @0x45d2c -> MainFrame_GameShowNotifySM @0x5bfe8 (restarts if _bInGame != 0)
  // - GameFrame_SetElementFunc @0x4336c -> GameFrame_ShowNotify @0x43138 (restarts loop 1 via SM_PlayBg(1))
  // - MiniGame_SetElementFunc @0x67d88 -> GameFrame_ShowNotify @0x43138 (restarts loop 1 via SM_PlayBg(1))
  // - OptMenu_OnMsgOpen @0x46dc4 -> MainFrame_Null @0x5b884 (stays silent)
  for (const owner of ['EventMgr', 'GameMenu', 'GameFrame', 'MiniGame']) {
    const { adapter, players } = stubWorld();
    adapter.handle({ type: 'title', phase: 'enter' }); // BGM 0
    adapter.handle({ type: 'opcode', opcode: 66, operand: 255 }); // free clip
    assert.equal(adapter.status().bgmId, null);

    adapter.suspend();
    assert.equal(adapter.resume({ owner }), true);
    assert.equal(adapter.status().policy.bgmPlaybackArmed, true, `${owner} arms playback`);

    adapter.handle({ type: 'bgmCheck' });
    adapter.handle({ type: 'bgmCheck' });
    assert.equal(adapter.status().bgmId, 0, `${owner} restarts BGM 0 after two checks`);
    assert.equal(players.length, 2);
    adapter.unmount();
  }

  // OptMenu / options registers MainFrame_Null @0x5b884: stays silent
  {
    const { adapter, players } = stubWorld();
    adapter.handle({ type: 'title', phase: 'enter' });
    adapter.handle({ type: 'opcode', opcode: 66, operand: 255 });
    assert.equal(adapter.status().bgmId, null);

    adapter.suspend();
    assert.equal(adapter.resume({ owner: 'OptMenu' }), true);
    assert.equal(adapter.status().policy.bgmPlaybackArmed, false, 'OptMenu does not arm playback');

    adapter.handle({ type: 'bgmCheck' });
    adapter.handle({ type: 'bgmCheck' });
    assert.equal(adapter.status().bgmId, null, 'OptMenu stays silent after two checks (null clip)');
    assert.equal(players.length, 1);
    adapter.unmount();
  }
});

test('rop2 S16-12: actual host context options-open -> suspend -> resume -> two checks stays silent (OptMenu_OnMsgOpen @0x46dc4 MainFrame_Null @0x5b884)', () => {
  // Shipped scene 0 F31 / scene 5: in-game room with BGM 2.
  // Options menu is opened (in-game menu tab 4: onOptLeaf).
  // OptMenu_OnMsgOpen @0x46dc4 calls res_freeBGMSound @0x714dc freeing BGM 2,
  // and registers MainFrame_Null @0x5b884 as its show/hide callbacks.
  // Host context inGame returns false while options owns the screen,
  // and elementOwner returns 'OptMenu'.
  // On suspend -> resume -> 2 watchdog checks: stays silent (bgmId === null).
  let rop2GameStarted = true;
  let menuOpen = true;
  let menuTab = 4;
  let menuInstalled = 4;
  let menuOverview = false;

  const mockMenu = {
    isOpen: () => menuOpen,
    snapshot: () => ({
      open: menuOpen,
      overview: menuOverview,
      tab: menuTab,
      installed: menuInstalled,
    }),
  };

  function rop2InstalledElementOwner() {
    return resolveRoP2InstalledElementOwner({
      rop2GameStarted,
      rop2Menu: mockMenu,
    });
  }

  const players = [];
  const hostCtx = {
    inGame: () => rop2GameStarted && rop2InstalledElementOwner() !== 'OptMenu',
    elementOwner: () => rop2InstalledElementOwner(),
    createPlayer: (src) => {
      const el = {
        src, loop: false, volume: -1, currentTime: 0,
        plays: 0, pauseCount: 0, onended: null, onerror: null,
        play() { this.plays += 1; return undefined; },
        pause() { this.pauseCount += 1; },
      };
      players.push(el);
      return el;
    },
  };

  const adapter = createRoP2AudioAdapter(hostCtx);
  adapter.mount();

  // Enter room with BGM 2
  adapter.handle({ type: 'map', music: 2 });
  assert.equal(adapter.status().bgmId, 2);

  // Open options menu leaf (tab 4) -> frees BGM 2 clip
  adapter.handle({ type: 'menu', menu: 'options', phase: 'open' });
  assert.equal(adapter.status().bgmId, null);
  assert.equal(adapter.status().policy.bgmClipLoaded, false);
  assert.equal(adapter.status().policy.loadedBgmIdx, 2);

  // Suspend
  assert.equal(adapter.suspend(), true);
  assert.equal(adapter.status().suspended, true);

  // Resume with actual host context (no arguments passed to resume)
  assert.equal(adapter.resume(), true);
  assert.equal(adapter.status().suspended, false);
  assert.equal(adapter.status().policy.bgmPlaybackArmed, false, 'OptMenu MainFrame_Null leaves playback unarmed');
  assert.equal(adapter.status().bgmId, null);

  // Two periodic watchdog checks
  adapter.handle({ type: 'bgmCheck' });
  assert.equal(adapter.status().bgmId, null);
  adapter.handle({ type: 'bgmCheck' });
  assert.equal(adapter.status().bgmId, null, 'stays silent after two checks: after.bgmId === null');

  // Returning from options to the room: GameFrame re-takes ownership
  menuOpen = false;
  assert.equal(rop2InstalledElementOwner(), 'GameFrame');
  assert.equal(hostCtx.inGame(), true);

  adapter.unmount();
});

test('rop2 S07-11: title and main-menu visibility resume emit 0 plays at show and 1 fresh play at first scheduled check', () => {
  // Native citations (libroomofprey2.arm32):
  // - MainFrame_HideNotify @0x5c0a8 tails to Stop @0x714f0 -> StopBgmSound @0x71484
  //   (MC_mdaStop @0x7a4c4, timeBgmInit @0x7123c _bBgmPlaying=0, _currentBgmClipIdx=0xff;
  //   _pBgmClip stays loaded).
  // - MainFrame_ShowNotify @0x5c048 runs the element show callback (@0x5c074),
  //   MyTimer_setTimer (@0x68c04) and ResumeSound (@0x71268).
  // - Title_SetElementFunc @0x384f4 installs Title_ShowNotify @0x3808c, which only
  //   clears MainFrame+0x58 = 0 (@0x38098); Title_Render @0x3863c tests +0x58 == 0
  //   (@0x38648..@0x38658) and calls SM_PlayBg(1) at @0x387dc..@0x387ec.
  // - MenuFrame_SetElementFunc @0x633c4 installs MainFrame_Null @0x5b884 as show/hide;
  //   the next scheduled timerCB @0x68cb4 calls CheckPlayBGM @0x71968 ->
  //   CheckAndPlayBGM @0x7189c (_bBgmPlaying == 0 && _pBgmClip != NULL -> PlayBgmSound @0x718e8..@0x71900).
  // - Restarting show callbacks (EventMgr/GameMenu/QuickMenu -> MainFrame_GameShowNotifySM @0x5bfe8;
  //   GameFrame/MiniGame -> GameFrame_ShowNotify @0x43138; CharMenu -> MainFrame_ShowNotifySM @0x5c014)
  //   still fresh-play synchronously inside ShowNotify.

  // 1. Title owner (explicit 'Title' and actual pre-game null owner) via title-render + bgmCheck:
  for (const resumeArg of [{ owner: 'Title' }, undefined]) {
    const { adapter, players } = stubWorld();
    adapter.handle({ type: 'title', phase: 'enter' });
    players[0].currentTime = 17;
    assert.equal(players.length, 1);
    assert.equal(players[0].plays, 1);

    assert.equal(adapter.suspend(), true);
    assert.equal(adapter.resume(resumeArg), true);
    assert.equal(players.length, 1, 'Title_ShowNotify @0x3808c emits 0 plays inside show');
    assert.equal(players[0].plays, 1, 'stopped title player is not replayed inside show');

    // Scheduled Title_Render (@0x387dc) followed by timerCB CheckPlayBGM (@0x68cb4):
    adapter.handle({ type: 'title', phase: 'render' });
    assert.equal(players.length, 2, 'Title_Render @0x387dc replays BGM 0 on first scheduled frame');
    assert.equal(players[1].src, bgmSrc(0));
    assert.equal(players[1].plays, 1);
    assert.equal(players[1].currentTime, 0);
    assert.equal(players[1].loop, true);

    adapter.handle({ type: 'bgmCheck' });
    adapter.handle({ type: 'bgmCheck' });
    assert.equal(players.length, 2, 'following scheduled checks do not replay BGM 0');
    assert.equal(players[1].plays, 1);
    adapter.unmount();
  }

  // 2. Main-menu owner (explicit 'MenuFrame' and actual pre-game null owner via resolveRoP2InstalledElementOwner):
  for (const resumeMode of ['explicit', 'hostCtx']) {
    const players = [];
    const adapter = createRoP2AudioAdapter({
      inGame: () => false,
      elementOwner: () => resolveRoP2InstalledElementOwner({ rop2GameStarted: false }),
      createPlayer: (src) => {
        const el = {
          src, loop: false, volume: -1, currentTime: 0,
          plays: 0, pauseCount: 0, onended: null, onerror: null,
          play() { this.plays += 1; return undefined; },
          pause() { this.pauseCount += 1; },
        };
        players.push(el);
        return el;
      },
    });
    adapter.mount();
    adapter.handle({ type: 'menu', menu: 'main', phase: 'open' });
    adapter.handle({ type: 'menu', menu: 'main', phase: 'render' });
    players[0].currentTime = 23;
    assert.equal(players.length, 1);
    assert.equal(players[0].plays, 1);

    assert.equal(adapter.suspend(), true);
    assert.equal(
      resumeMode === 'explicit' ? adapter.resume({ owner: 'MenuFrame' }) : adapter.resume(),
      true,
    );
    assert.equal(players.length, 1, 'MenuFrame MainFrame_Null @0x5b884 emits 0 plays inside show');
    assert.equal(players[0].plays, 1);

    // First scheduled CheckPlayBGM (@0x68cb4 -> CheckAndPlayBGM @0x7189c):
    adapter.handle({ type: 'bgmCheck' });
    assert.equal(players.length, 2, 'CheckAndPlayBGM @0x7189c replays retained BGM 0 on pump 1');
    assert.equal(players[1].src, bgmSrc(0));
    assert.equal(players[1].plays, 1);
    assert.equal(players[1].currentTime, 0);
    assert.equal(players[1].loop, true);

    // Subsequent scheduled check: 0 additional plays
    adapter.handle({ type: 'bgmCheck' });
    assert.equal(players.length, 2);
    assert.equal(players[1].plays, 1);
    adapter.unmount();
  }

  // 3. Owners whose show callback calls SM_PlayBg(1) still fresh-play synchronously at resume():
  for (const owner of ['EventMgr', 'GameMenu', 'GameFrame', 'MiniGame', 'QuickMenu', 'CharMenu']) {
    const { adapter, players } = stubWorld();
    adapter.handle({ type: 'map', music: 3 });
    assert.equal(players.length, 1);

    assert.equal(adapter.suspend(), true);
    assert.equal(adapter.resume({ owner, inGame: owner !== 'CharMenu' }), true);
    assert.equal(players.length, 2, `${owner} fresh-plays retained BGM synchronously in ShowNotify`);
    assert.equal(players[1].plays, 1);
    adapter.handle({ type: 'bgmCheck' });
    assert.equal(players.length, 2, `${owner} does not double-play on the next bgmCheck`);
    adapter.unmount();
  }
});
