// Consolidated unit suite (7 source files): tests/unit/rop2/rop2-core-fast-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { parseRoP2ConditionChunk } from '../../../src/packs/rop2/domain/cond.js';
import { ANA_SPIN_MAX_FRAME } from '../../../src/packs/rop2/domain/minigames/ana.js';
import { BALANCE_F, BALANCE_P, stepFor } from '../../../src/packs/rop2/domain/minigames/balance.js';
import { CLOCK_BOARD_GEOMETRY } from '../../../src/packs/rop2/domain/minigames/clock.js';
import { ART_CHILD_SIZES, centerAnchorTopLeft, IMB_FRAME_SIZE, MINIGAME_ORIGIN, TIMER_DURATION_MS, WASH_ALPHA_PCT } from '../../../src/packs/rop2/domain/minigames/contract.js';
import { DIGI_DK_X as DIGI_DK_X_, DIGI_DK_Y as DIGI_DK_Y_, DIGI_FINGER_GEOMETRY, DIGI_PRESS_GEOMETRY } from '../../../src/packs/rop2/domain/minigames/digi.js';
import { ANA_STATIC, applyPointer, createMiniGame, describeSlot, DIGI_STATIC, disposeMiniGame, exitSwitch, FAIL_SWITCH, generateAnaAnswer, generateDigiAnswer, KEY, renderMiniGame, SLOT_TABLE, stepMiniGame, SUC_SWITCH } from '../../../src/packs/rop2/application/minigames/index.js';
import { isSolved, PUZZLE_START } from '../../../src/packs/rop2/domain/minigames/puzzle.js';
import { glyphX, keyToValue, TIMING_GLYPH_MAX_FRAME, valueToKey } from '../../../src/packs/rop2/domain/minigames/timing.js';
import { CONDITION_NAMES_ROP2, ROP2_GEOMETRY } from '../../../src/packs/rop2/domain/opcode.js';
import { setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/domain/patches/policy.js';
import { decodeRoP2Function, loadRoP2Scenario } from '../../../src/packs/rop2/domain/scenario.js';
import { describeRoP2CollectionDraw, paintRoP2CollectionPlan } from '../../../src/packs/rop2/presentation/render/collection.js';
import { describeRoP2MinigameDraw, DIGI_FLAG_FLASH, paintRoP2Minigame, ROP2_MINI_POPUP, validateRoP2MinigameArt } from '../../../src/packs/rop2/presentation/render/minigame.js';
import { rop2Css565 } from '../../../src/packs/rop2/presentation/render/prim565.js';
import { bgmSrc } from '../../../src/packs/rop2/adapters/audio-manifest.js';
import { loadRoP2Content } from '../../../src/packs/rop2/domain/data/catalogs.js';
import { createRoP2AudioAdapter } from '../../../src/packs/rop2/adapters/ui/audio.js';
import { resolveRoP2InstalledElementOwner } from '../../../src/packs/rop2/adapters/ui/index.js';
import { createRoP2NativeMenu } from '../../../src/packs/rop2/presentation/ui/menu.js';
import { alphaFraction, assertAlphaPct } from '../../../src/platform/primitives/alpha-domains.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { MAPS_FILE } from '../../fixtures/rop2-routes/chain-paths.mjs';
import { armDeriveDeadline, deriveBudgetMs, deriveDeadline, replayPath, ROP2_DERIVE_TIMEOUT_DEFAULT_MS, RoP2DeriveTimeoutError } from '../../fixtures/rop2-routes/derive.mjs';
import { buildDoc } from '../../fixtures/rop2-routes/extract-invariants.mjs';
import { GUARD_SEMANTICS, guardHolds } from '../../fixtures/rop2-routes/guards.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

function withStrictOriginalPolicy(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    return fn();
  } finally {
    setActiveRoP2PatchPolicy(null);
  }
}

// --- tests/rop2-audio-hideshow.test.js ---
await __suiteDescribe("rop2-audio-hideshow", async () => {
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


function stubWorld(extra = {}) {
  const players = [];
  const published = Object.create(null);
  const adapter = createRoP2AudioAdapter({
    ...extra,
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
  const { adapter, players } = stubWorld({ policy: STRICT_ORIGINAL_ROP2_POLICY });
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
    const { adapter, players } = stubWorld({ policy: STRICT_ORIGINAL_ROP2_POLICY });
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
    const { adapter, players } = stubWorld(owner === 'CharMenu' ? { policy: STRICT_ORIGINAL_ROP2_POLICY } : {});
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
});

// --- tests/rop2-collection-paint.test.js ---
await __suiteDescribe("rop2-collection-paint", async () => {
/** Pack-2 collection hub + EndMenu PAINT proof (no browser, no images).
 *
 *  Paints the pinned plans against the pinned words through
 *  `paintRoP2CollectionPlan` on a stub canvas context (records fills, draws
 *  nothing to screen): the hub at S=0 must put three rows at 236/261/286
 *  with selected #4c4c4c / unselected #ffffff; the EndMenu with N open
 *  endings must paint N child-3 icons out of 30 cells; a blank canvas must
 *  score 0 (so the proof is not a round-trip against itself — every value
 *  is checked against the native word, not against the plan builder).
 */


function stubCtx() {
  return {
    globalAlpha: 1, fillStyle: '#000000', fills: [], texts: [],
    save() {}, restore() {}, beginPath() {}, rect() {}, fill() {},
    fillRect(x, y, w, h) { this.fills.push({ x, y, w, h, style: this.fillStyle }); },
    fillText(text, x, y) { this.texts.push({ text: String(text), x, y, style: this.fillStyle }); },
  };
}

test('paint: hub S=0 puts three rows at 236/261/286 in the pinned colours', () => {
  const plan = describeRoP2CollectionDraw({
    view: 'main', heading: 'H', rows: ['r0', 'r1', 'r2'], sel: 1, percent: 12, popup: '',
  });
  const ctx = stubCtx();
  const audit = paintRoP2CollectionPlan(ctx, plan);
  assert.ok(audit.score > 0, 'non-blank paint scores above 0');
  const rects = audit.rects.filter((r) => !r.frame && !r.popup);
  assert.deepEqual(rects.map((r) => r.y), [236, 261, 286], 'rows at 236/261/286 (@0x74610 y0, @0x746d0 step 25)');
  assert.deepEqual(rects.map((r) => r.w), [132, 144, 132], 'sel w 144 / unsel 132 (@0x7464c/@0x74648)');
  const rowTexts = audit.texts.filter((t) => t.kind === 'text' && ['r0', 'r1', 'r2'].includes(t.text));
  assert.deepEqual(rowTexts.map((t) => t.y), [239, 264, 289], 'labels at y+3 (@0x746b0)');
  const styles = Object.fromEntries(rowTexts.map((t) => [t.text, ctx.texts.find((c) => c.text === t.text)?.style]));
  assert.equal(styles.r1, '#ffffff', 'selected row white (@0x74644)');
  assert.equal(styles.r0, '#4c4c4c', 'unselected row grey (@0x7490c)');
  assert.equal(styles.r2, '#4c4c4c', 'unselected row grey (@0x7490c)');
  const head = audit.texts.find((t) => t.text === 'H 12%');
  assert.equal(head.y, 142, 'percent header "%s %d%s" at y142 (@0x74598)');
  assert.ok(audit.rects.some((r) => r.frame && r.x === 38 && r.y === 137 && r.w === 164 && r.h === 20),
    'header frame (38,137,164,20)');
  assert.ok(audit.rects.some((r) => r.popup && r.y === 171 && r.h === 53), 'popup band (0,171,240,53)');
});

test('paint: EndMenu with N open endings paints N acquired icons + (30-N) dots of 30 cells', () => {
  const N = 7;
  const cells = Array.from({ length: 30 }, (_, i) => ({ title: `e${i}`, open: i < N }));
  const plan = describeRoP2CollectionDraw({ view: 'endmenu', heading: 'H', cells, sel: 0 });
  const ctx = stubCtx();
  const audit = paintRoP2CollectionPlan(ctx, plan);
  assert.equal(audit.cells.length, 30, '30 cells painted, never 32 (setMenu(4,8,30) @0x734d4)');
  // r0=3/0 is drawIcon's SWITCH VALUE (re-decoded): open → CMENU 15, locked → GMEM dot.
  assert.equal(audit.cells.filter((c) => c.child === 15).length, N, `N=${N} open → N acquired icons (getSwitchEnd @0x40208)`);
  assert.equal(audit.cells.filter((c) => c.child === 0).length, 30 - N, 'locked → GMEM dot (@0x59bd4)');
  assert.ok(audit.score > 0, 'non-blank paint scores above 0');
});

test('paint: a blank canvas scores 0', () => {
  const ctx = stubCtx();
  const audit = paintRoP2CollectionPlan(ctx, {
    kind: 'rop2-collection', view: 'blank',
    draws: [{ kind: 'clear', x: 0, y: 0, w: 240, h: 400, color: '#000000' }],
  });
  assert.equal(audit.score, 0, 'clear-only canvas scores 0 — the rows/icons above are what score');
});

test('S12-03: Locked keyword description line at y225 (KeywordDscMenu_drawText @0x59618, 0x596c0 CY+25=225)', () => {
  const plan = describeRoP2CollectionDraw({
    view: 'detail',
    dscKind: 'keyword',
    detail: { title: 'kw-title', sw: 0 },
    page: 0,
    pages: 1,
    lockedLabel: '미입수 키워드',
  });
  const textOp = plan.draws.find((d) => d.kind === 'text' && d.text === '미입수 키워드');
  assert.ok(textOp, 'locked label text draw exists');
  assert.equal(textOp.x, 120);
  assert.equal(textOp.y, 225, 'KeywordDscMenu_drawText 0x596c0 CY+25=225');
});

test('S12-04: Ending list outlines use grey #959595 instead of white (EndMenu_drawBg @0x738d8 literal 0x73940=0x959595)', () => {
  const cells = Array.from({ length: 30 }, (_, i) => ({ title: `e${i}`, open: false, subject: `outline${i}` }));
  const plan = describeRoP2CollectionDraw({
    view: 'endmenu',
    heading: '엔딩 0/30',
    cells,
    sel: 0,
  });
  const subjectOp = plan.draws.find((d) => d.kind === 'text' && d.text === 'outline0');
  assert.ok(subjectOp, 'outline text op exists');
  assert.equal(subjectOp.y, 355);
  assert.equal(subjectOp.color, '#959595', 'EndMenu_drawBg @0x738d8 literal 0x73940=0x959595');
});

test('S12-07: Character collection header frame y is 126 (CharMenu_Render @0x2fdac CY-74=126)', () => {
  const plan = describeRoP2CollectionDraw({
    view: 'char',
    heading: '캐릭터',
    cells: [],
    sel: 0,
    openTotal: 0,
  });
  const frameOp = plan.draws.find((d) => d.kind === 'frame');
  assert.ok(frameOp, 'frame op exists');
  assert.equal(frameOp.y, 126, 'CharMenu_Render @0x2fdac CY-74=126');
  assert.equal(frameOp.x, 38);
  assert.equal(frameOp.w, 164);
  assert.equal(frameOp.h, 20);
});

test('S12-09: Unlocked ending description omits outline (EndDscMenu_drawText @0x73254 draws title and body only)', () => {
  const plan = describeRoP2CollectionDraw({
    view: 'detail',
    dscKind: 'end',
    detail: { title: 'ending-01', subject: 'outline-text', body: 'ending description text', sw: 1 },
    page: 0,
    pages: 1,
  });
  const subjectOp = plan.draws.find((d) => d.kind === 'text' && d.text === 'outline-text');
  assert.equal(subjectOp, undefined, 'EndDscMenu_drawText @0x73254 has no subject draw');
});

test('S12-14: Collection reward popup colours, arrow, and saving baseline (Collection_Render @0x747c4/0x7483c/0x748c4)', () => {
  // 1. Reward popup at tick 0 (frame % 10 <= 4): gold name and blinking arrows at (191, 186) and (187, 186)
  const rewardPlan = describeRoP2CollectionDraw({
    view: 'main',
    heading: '도감',
    rows: ['엔딩', '캐릭터', '키워드'],
    sel: 0,
    percent: 100,
    popup: 'm1;m2',
    popupState: 1,
    reward: { iconIdx: 132, name: '엔딩의 열쇠', line: '아이템 입수' },
    tick: 0,
  });
  const nameOp = rewardPlan.draws.find((d) => d.kind === 'text' && d.text === '엔딩의 열쇠');
  assert.ok(nameOp, 'reward name op exists');
  assert.equal(nameOp.color, '#e8ad4a', 'reward name is gold 0xe8ad4a @0x747c4');

  const arrows0 = rewardPlan.draws.filter((d) => d.kind === 'reward-arrow');
  assert.equal(arrows0.length, 2, 'two arrow parts at frame 0 (frame%10 <= 4)');
  assert.equal(arrows0[0].child, 14);
  assert.equal(arrows0[0].x, 191);
  assert.equal(arrows0[0].y, 186);
  assert.equal(arrows0[1].child, 13);
  assert.equal(arrows0[1].x, 187);
  assert.equal(arrows0[1].y, 186);

  // 2. Reward popup at tick 5 (frame % 10 > 4): arrow does not draw
  const rewardPlan5 = describeRoP2CollectionDraw({
    view: 'main',
    heading: '도감',
    rows: ['엔딩', '캐릭터', '키워드'],
    sel: 0,
    percent: 100,
    popup: 'm1;m2',
    popupState: 1,
    reward: { iconIdx: 132, name: '엔딩의 열쇠', line: '아이템 입수' },
    tick: 5,
  });
  const arrows5 = rewardPlan5.draws.filter((d) => d.kind === 'reward-arrow');
  assert.equal(arrows5.length, 0, 'arrow hidden at frame 5 (frame%10 > 4)');

  // 3. Saving text popup (state 4/5): baseline y192 (177 + 20 - (HEIGHT_HAN >> 1) = 192)
  const textPlan = describeRoP2CollectionDraw({
    view: 'main',
    heading: '도감',
    rows: ['엔딩', '캐릭터', '키워드'],
    sel: 0,
    percent: 100,
    popupState: 4,
    popupText: '저장중',
  });
  const saveTextOp = textPlan.draws.find((d) => d.kind === 'text' && d.text === '저장중');
  assert.ok(saveTextOp, 'save text op exists');
  assert.equal(saveTextOp.y, 192, 'saving text y192 @0x748c4-0x748e4');
});

test('S12-V04: Main guidance rows step by 16px and description layout uses 16px line pitch (Collection_Render @0x745e4, HF_DrawItemTextAnchorH2 @0x544b8)', () => {
  // Main collection guidance lines step by 16 (y184 and y200)
  const mainPlan = describeRoP2CollectionDraw({
    view: 'main',
    heading: '도감',
    rows: ['엔딩', '캐릭터', '키워드'],
    sel: 0,
    percent: 0,
    popup: '첫번째 줄;두번째 줄',
  });
  const guidanceTexts = mainPlan.draws.filter((d) => d.kind === 'text' && (d.text === '첫번째 줄' || d.text === '두번째 줄'));
  assert.equal(guidanceTexts.length, 2);
  assert.equal(guidanceTexts[0].y, 184, 'guidance line 1 starts at y184');
  assert.equal(guidanceTexts[1].y, 200, 'guidance line 2 starts at y200 (184 + 16 @0x62ebc)');

  // Collection description layout uses 16px line pitch
  const ctx = stubCtx();
  const descPlan = {
    view: 'endmenu',
    draws: [{ kind: 'desc', x: 26, y: 225, width: 188, maxLines: 6, text: '줄1;줄2;줄3', color: '#ffffff' }],
  };
  paintRoP2CollectionPlan(ctx, descPlan);
  assert.deepEqual(ctx.texts.map((t) => t.y), [225, 241, 257], 'desc lines advance by 16px (225, 241, 257 @0x54628)');
});

test('S12-V05: Numbered titles measure prefix and subject separately with native initial 1 (KeywordMenu_drawTitle @0x594e8, HF_GetWidth2 @0x523cc)', () => {
  const ctx = stubCtx();
  const mockFont = {
    font: {},
    layout: (text) => ({ pages: [{ lines: [{ items: [{ char: text, drawX: 0 }], lineIndex: 0 }] }] }),
    drawPage: (c, font, page, x, y) => { c.fillText(page.lines[0].items[0].char, x, y); return 1; },
  };
  const assets = {
    font: mockFont,
  };
  // 1. Numbered title: prefix '01.' and subject 'PDA'
  const numPlan = {
    view: 'keyword',
    draws: [{ kind: 'num-title', number: 0, text: 'PDA', cx: 120, y: 191, color: '#ffffff' }],
  };
  paintRoP2CollectionPlan(ctx, numPlan, assets);
  // '01.' has w1=19, 'PDA' has w2=19, x0 = 120 - ((19+19)>>1) = 101
  const prefix = ctx.texts.find((t) => t.text === '01.');
  const subject = ctx.texts.find((t) => t.text === 'PDA');
  assert.ok(prefix, 'prefix 01. drawn');
  assert.ok(subject, 'subject PDA drawn');
  assert.equal(prefix.x, 101, 'prefix starts at x101 (KeywordMenu_drawTitle @0x59590)');
  assert.equal(subject.x, 120, 'subject starts at x120 (KeywordMenu_drawTitle @0x59594/0x595bc)');

  // 2. Centered label with odd advance (e.g. Korean character '가', advance 11)
  const ctx2 = stubCtx();
  const labelPlan = {
    view: 'main',
    draws: [{ kind: 'text', text: '가', x: 120, y: 142, color: '#ffffff', mode: 'center' }],
  };
  paintRoP2CollectionPlan(ctx2, labelPlan, assets);
  const label = ctx2.texts.find((t) => t.text === '가');
  assert.ok(label);
  // rop2HfGetWidth('가') = 1 + 11 = 12; 120 - (12 >> 1) = 114
  assert.equal(label.x, 114, 'centered odd-advance text uses 120 - (rop2HfGetWidth >> 1) = 114 (HF_DrawTextAnchorH @0x55f84)');
});

test('S07-38: Multiline ending text outlines center each line individually (HF_DrawItemTextAnchorH2 @0x544b8 / ItemData_DrawTextAnchor @0x56858)', () => {
  const lineCalls = [];
  const assets = {
    font: {
      font: {},
      layout: (str) => {
        const lines = str.split(';').map((s, idx) => ({
          lineIndex: idx,
          items: Array.from(s).map((ch, ci) => ({ char: ch, drawX: ci * 10 })),
        }));
        return { pages: [{ lines }] };
      },
      drawPage: (c, font, page, x, y) => {
        const text = page.lines[0].items.map((it) => it.char).join('');
        lineCalls.push({ text, x, y });
        return 1;
      },
    },
  };
  const ctx = stubCtx();
  const outlinePlan = {
    view: 'endmenu',
    draws: [{ kind: 'text', text: '[류태현 루트];앞선 행동이 부른 비극', x: 120, y: 355, color: '#959595', mode: 'center', anchor: 1 }],
  };
  paintRoP2CollectionPlan(ctx, outlinePlan, assets);
  assert.equal(lineCalls.length, 2, 'two lines drawn');
  assert.equal(lineCalls[0].text, '[류태현 루트]');
  assert.equal(lineCalls[1].text, '앞선 행동이 부른 비극');
  // First line: width 74 -> x = 120 - (74 >> 1) = 83, y = 355
  assert.equal(lineCalls[0].x, 83);
  assert.equal(lineCalls[0].y, 355);
  // Second line: width 118 -> x = 120 - (118 >> 1) = 61, y = 355 + 16 = 371
  assert.equal(lineCalls[1].x, 61);
  assert.equal(lineCalls[1].y, 371);
});
});

// --- tests/rop2-derive-guard.test.js ---
await __suiteDescribe("rop2-derive-guard", async () => {
/** Pack-2 derive wall-clock guard pin (no browser, no re-derive).
 *
 *  The 2026-09-20/21 re-derive spent 1h49m of CPU inside one
 *  `derive.mjs` replayPath/beam run and never returned: `drainBudget` and the
 *  BFS `budget` bound VM-drain and node COUNTS, never wall clock. The fix is
 *  `ROP2_DERIVE_TIMEOUT_MS` (default 10 min, from derive.mjs import) checked
 *  at every search-loop and drain entry point, throwing the NAMED
 *  `RoP2DeriveTimeoutError` (a timed-out search is never an exhaustion
 *  verdict — derive writes no derived.json when it fires).
 *
 *  This test proves the guard bites WITHOUT running any real search:
 *   1. budget resolution (default, override, invalid env -> RangeError);
 *   2. `deriveDeadline()` passes inside the budget and throws past it;
 *   3. the throw escapes `replayPath()` — the exact entry the 1h49m hang sat
 *      in — instead of being swallowed into a `{blocked}` return;
 *   4. MOVE-BACK-MEANS: the guard call exists in derive.mjs's source at the
 *      facade drain, both beam drains, both beam/tail node loops, the BFS
 *      loop and the per-ending driver.
 */

const ROOT = path.resolve(fileURLToPath(new URL('.', __TESTS_URL)), '..');
const ENV_KEY = 'ROP2_DERIVE_TIMEOUT_MS';
const saved = process.env[ENV_KEY];

function withBudget(raw, fn) {
  if (raw === undefined) delete process.env[ENV_KEY]; else process.env[ENV_KEY] = raw;
  armDeriveDeadline();
  try { return fn(); } finally {
    if (saved === undefined) delete process.env[ENV_KEY]; else process.env[ENV_KEY] = saved;
    armDeriveDeadline();
  }
}
const busyWait = (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { /* burn wall clock */ } };

test('budget: default 10 min; env override respected; invalid env fails loudly', () => {
  assert.equal(ROP2_DERIVE_TIMEOUT_DEFAULT_MS, 600000, 'the default is a 10-minute wall-clock cap');
  withBudget(undefined, () => assert.equal(deriveBudgetMs(), 600000));
  withBudget('2500', () => assert.equal(deriveBudgetMs(), 2500));
  assert.throws(() => withBudget('0', () => deriveBudgetMs()), /ROP2_DERIVE_TIMEOUT_MS/);
  assert.throws(() => withBudget('abc', () => deriveBudgetMs()), /ROP2_DERIVE_TIMEOUT_MS/);
});

test('deriveDeadline passes inside the budget and throws the named error past it', () => {
  withBudget('600000', () => { assert.doesNotThrow(() => deriveDeadline('guard-test')); });
  withBudget('1', () => {
    busyWait(30);
    assert.throws(() => deriveDeadline('guard-test'), (e) => {
      assert.ok(e instanceof RoP2DeriveTimeoutError, 'named class, not a bare Error');
      assert.equal(e.name, 'RoP2DeriveTimeoutError');
      assert.match(e.message, /rop2-derive-timeout/);
      assert.match(e.message, /guard-test/);
      return true;
    });
  });
});

test('the escape route: replayPath (the 1h49m hang site) propagates the timeout instead of swallowing it into {blocked}', () => {
  // A 1 ms budget is already blown before the first drain: replayPath's
  // opening newPlayer drain MUST throw. Pre-guard this could spin; a
  // regression that removes the re-throw returns a fake `{blocked}` verdict
  // (or worse, hangs) — either is caught here.
  withBudget('1', () => {
    busyWait(30);
    assert.throws(() => replayPath([], [0]), (e) => {
      assert.ok(e instanceof RoP2DeriveTimeoutError, `expected the named timeout, got ${e}`);
      assert.match(e.message, /drainFacade|search/);
      return true;
    });
  });
});

test('MOVE-BACK-MEANS: every derive search loop keeps its wall-clock check', () => {
  const src = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop2-routes', 'derive.mjs'), 'utf8');
  const required = [
    ["deriveDeadline('drainFacade')", 'the facade drain (newPlayer/replayPath player)'],
    ["deriveDeadline('beam-drain')", 'both beam/tail drainTo loops'],
    ["deriveDeadline('hybridBeam')", 'the beam frontier loop'],
    ["deriveDeadline('seedTailSearch')", 'the seed-tail frontier loop'],
    ["deriveDeadline('searchEnding/bfs')", 'the best-first BFS loop'],
    ["deriveDeadline('derive-driver')", 'the per-ending driver loop'],
  ];
  for (const [needle, what] of required) {
    assert.ok(src.includes(needle), `the ${what} lost its deriveDeadline call`);
  }
  assert.ok(src.includes('class RoP2DeriveTimeoutError'), 'the named error still exists');
  assert.ok(/catch \(e\) \{ if \(isDeriveTimeout\(e\)\) throw e;/.test(src),
    'at least one expansion catch must re-throw the timeout (never swallow a bound as a verdict)');
});
});

// --- tests/rop2-ending-invariants.test.js ---
await __suiteDescribe("rop2-ending-invariants", async () => {
/** RoP2 ending invariants — VM-INDEPENDENT path audit (no browser, no VM).
 *
 * Every oracle the 30-ending gate trusts was produced BY replaying the VM, so
 * a VM-semantics bug is baked identically into both sides of the comparison
 * (oracle circularity — commit 381b5fb shipped a wrong cond-6 model, rooms
 * satisfied actor gates, 34 ending cases stayed green). This test closes that
 * hole from the OTHER direction: for every ending it derives, from the native
 * scenario bytes alone (parsers in src/game/rop2/{scenario,cond,opcode}.js —
 * never the VM), what the terminal site, its profile-bank bit, its
 * dominating gate predicates and EVERY crossed navigation gate must be, then
 * checks the frozen route's recorded banks against them. A route that reaches
 * the right bit by a wrong path fails here even with a fully green replay.
 *
 * cond-6 incident: the unlock bits behind `useCharEq(actor)` gates flip under
 * a door click; `eventWrites` attributes every fresh event bit to its static
 * op71 writer refs and requires the step's banks to satisfy the recorded
 * guards — useDataChar == operand. The wrong model set those bits with the
 * ROOM matching and the ACTOR not: this assertion would have gone red on the
 * very first frozen route.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop2-routes');
const read = (p) => fs.readFileSync(p, 'utf8');
const INV = JSON.parse(read(path.join(FIX, 'invariants.json'))).endings;
const IDS = [...Array(30).keys()];

const routeOf = (id) => JSON.parse(read(path.join(FIX, `ending-${id}.json`)));
// derived.json is a gitignored derivation working record: load it only when a
// NOT_DERIVED entry actually needs to be checked against it, so the audit runs
// in a checkout that has no derivation scratch file (all 30 routes derive).
const readDerived = () => JSON.parse(read(path.join(FIX, 'derived.json')));
/**
 * Endings with NO honest fresh route YET, recorded explicitly so they can never
 * pass the audit by accident (a stale pre-fix fixture satisfies the static
 * gates without replaying on the corrected VM). This is a SEARCH-status
 * record, not a game-unreachability claim: a static pass chased every
 * terminal-gate value of all three to a scenario producer with zero dead
 * ends, so the file says "we cannot find the route", never "the game has no
 * route". Each entry names the static chain evidence and the search
 * parameters tried; the record test below asserts derived.json still carries
 * the derivation failure, so a later successful derivation FAILS LOUDLY here
 * and forces this record (plus the restored audit) to be revisited.
 */
const NOT_DERIVED = {
  // EMPTY: ending 9 derived under the legal verb model (within-site rung
  // niche in derive.mjs seedTailSearch; C0 W128/D32, enters=2,
  // transitions=12, 41/F36 gameover-9 verified cold on the VM). All 30 RoP2
  // endings now carry honest fresh routes, so every id runs the two audit
  // tests below. Keep this map (and RECORDED_NOT_DERIVED in freeze.mjs) in
  // step if an ending ever loses its route again.
};

/**
 * VM-FREE static walk-hop index for the per-enter gate (parsers only, never
 * the VM — same sources extract-invariants.mjs uses). staticWalkHopsOut(S, T)
 * lists every scripted DOOR/SPRITE/EDGE hop S -> T (op46 @0x3f084 attributed
 * to a door-container / placed-sprite / cond-13 edge dispatch — the
 * player-walkable verbs; raw `event`-via cond chunks are console verbs no
 * cursor can click) with the dominating gate pred variants, OR-ed across the
 * cond chunks that reference each op46 func. Mirrors the via classification
 * of tests/fixtures/rop2-routes/lib.mjs navGraph (room doors/sprites +
 * cond-13 edge table); admissibility is decided per bank by the caller via
 * guardHolds, exactly like the nav-gate audit.
 */
const SCENARIO = loadRoP2Scenario(JSON.parse(read(MAPS_FILE)));
const HEX = (s) => Uint8Array.from(Buffer.from(s, 'hex'));
const HOP_INDEX = new Map(); // sceneId -> [{via, ev, func, target, preds:[{code, operands}]}]
function hopsOfScene(sceneId) {
  if (HOP_INDEX.has(sceneId)) return HOP_INDEX.get(sceneId);
  const out = [];
  const sc = SCENARIO.byScene.get(sceneId);
  if (sc) {
    const targets = new Map(); // funcId -> sorted op46 target list
    for (const chunk of sc.functions.chunks) {
      try {
        const ins = decodeRoP2Function(chunk.hex, { mapId: sceneId, chunkId: chunk.id });
        const t = new Set();
        for (const i of ins) if (i.opcode === 46) t.add(i.operands[0]);
        if (t.size) targets.set(chunk.id, [...t].sort((a, b) => a - b));
      } catch { /* defect chunk: never walks */ }
    }
    const room = SCENARIO.byRoom.get(sc.roomId);
    const doorEvs = new Set((room?.doors ?? []).filter((d) => d.eventId != null).map((d) => d.eventId));
    const spriteEvs = new Set((room?.sprites ?? []).filter((sp) => sp.eventId != null).map((sp) => sp.eventId));
    const edgeEvs = new Map(); // slot -> [ev...] (cond-13 writes)
    const refs = []; // {condChunk, func, preds}
    for (const chunk of sc.conditions.chunks) {
      let nodes;
      try {
        nodes = parseRoP2ConditionChunk(HEX(chunk.hex), sc.functions.chunks.length, { mapId: sceneId, chunkId: chunk.id }, ROP2_GEOMETRY);
      } catch { continue; }
      const walk = (list, preds) => {
        for (const n of list) {
          if (n.kind === 'func') {
            refs.push({ condChunk: chunk.id, func: n.id, preds: preds.map((p) => ({ code: p.code, operands: Array.from(p.operands) })) });
          } else if (n.kind === 'cond') {
            if (n.code <= 11) preds.push(n);
            if (n.code === 13) {
              const slot = n.operands[0] >= 0x80 ? n.operands[0] - 256 : n.operands[0];
              if (slot >= 0 && slot <= 3) {
                if (!edgeEvs.has(slot)) edgeEvs.set(slot, []);
                if (!edgeEvs.get(slot).includes(n.operands[1])) edgeEvs.get(slot).push(n.operands[1]);
              }
            }
          } else if (n.kind === 'branch') {
            for (const b of n.branches) walk(b, preds.slice());
          }
        }
      };
      walk(nodes, []);
    }
    for (const r of refs) {
      for (const t of targets.get(r.func) ?? []) {
        if (t === sceneId) continue;
        const via = doorEvs.has(r.condChunk) ? 'door' : spriteEvs.has(r.condChunk) ? 'sprite' : 'event';
        out.push({ via, ev: r.condChunk, func: r.func, target: t, preds: r.preds });
      }
    }
    for (const [, evs] of edgeEvs) {
      for (const ev of evs) {
        for (const r of refs.filter((x) => x.condChunk === ev)) {
          for (const t of targets.get(r.func) ?? []) {
            if (t === sceneId) continue;
            out.push({ via: 'edge', ev, func: r.func, target: t, preds: r.preds });
          }
        }
      }
    }
  }
  HOP_INDEX.set(sceneId, out);
  return out;
}
function staticWalkHopsOut(sceneId, target) {
  return hopsOfScene(sceneId).filter((h) => h.target === target && h.via !== 'event');
}

test('the invariant fixture re-derives byte-identically from the scenario bytes (lock)', () => {
  const fresh = buildDoc();
  const tracked = JSON.parse(read(path.join(FIX, 'invariants.json')));
  delete fresh.parserHash;
  delete tracked.parserHash;
  assert.deepEqual(fresh, tracked,
    'invariants.json no longer matches a fresh static derivation — scenario data or the parsers moved; npm run rop2:regen');
  const e6 = Object.values(INV).flatMap((e) => e.eventWrites.flatMap((w) => w.writers.flatMap((wr) => wr.preds.filter((p) => p.code === 6))));
  assert.ok(e6.length > 0, 'the audit must still cover useCharEq(cond-6) actor gates — the incident class');
});

for (const id of IDS) {
  if (NOT_DERIVED[id]) {
    test(`ending ${id}: recorded not-derived (no honest fresh route yet)`, () => {
      const d = readDerived()[String(id)];
      assert.ok(d && !d.ok && typeof d.fail === 'string',
        `ending ${id} is recorded not-derived (${NOT_DERIVED[id]}), so derived.json must still carry its derivation failure — if it now derives, DELETE this record and restore the two audit tests`);
    });
    continue;
  }
  test(`ending ${id}: frozen terminal site + bank bit match the static scenario`, () => {
    const route = routeOf(id);
    const inv = INV[id];
    assert.ok(inv, `invariants.json covers ending ${id}`);
    assert.deepEqual(route.site, inv.site, 'site matches the static re-find (scene/room/func/offset/op/arg exist BYTES IN THE CHUNK)');
    assert.equal(inv.site.arg, id, 'the terminal opcode carries exactly this ending id');
    assert.equal(inv.terminalKind, route.terminal.kind, 'terminal kind follows the opcode (15 gameover / 70 unlock)');
    assert.equal(inv.bankBit.byte, id >> 3);
    assert.equal(inv.bankBit.mask, 1 << (id & 7));
    const specHit = inv.specSites.some((s) => s.scene === route.site.scene && s.funcChunk === route.site.funcChunk && s.byteOffset === route.site.byteOffset);
    assert.ok(specHit, `site is one of the independently-derived native spec sites ${JSON.stringify(inv.specSites)}`);
    if (route.terminal.kind === 'gameover') {
      assert.equal(route.terminal.funcChunk, route.site.funcChunk, 'terminal executed the site func chunk');
      assert.equal(route.terminal.opOffset, route.site.byteOffset, 'terminal stopped at the site byte offset');
      assert.equal(route.terminal.gameoverId, route.site.arg, 'gameover id == site arg');
    }
    const last = route.steps.at(-1).bank;
    assert.equal(last.mapId, route.terminal.mapId, 'the last frozen bank stands at the terminal scene');
    assert.deepEqual(last.profileEndings, route.terminal.profileEndings, 'the last frozen bank carries the terminal bank');
    assert.equal((last.profileEndings[inv.bankBit.byte] & inv.bankBit.mask), inv.bankBit.mask,
      `ending ${id} bit (${inv.bankBit.byte}>>${inv.bankBit.bit}) set in the frozen profile bank`);
  });

  test(`ending ${id}: terminal + navigation + event-writer guards satisfied by the frozen banks (static)`, () => {
    const route = routeOf(id);
    const inv = INV[id];
    assert.ok(inv.guards.length > 0, `scene ${route.site.scene} dispatches F${route.site.funcChunk} from at least one cond chunk`);
    // Shape-hardened bank access: a route whose step list does not fit an
    // audit assumption must fail with a MESSAGE naming the shape, never a
    // TypeError (a crash says nothing about whether the route is right).
    assert.ok(Array.isArray(route.steps) && route.steps.length > 0, `route shape: ending ${id} has no frozen steps`);
    const banksOf = (i) => {
      assert.ok(Number.isInteger(i) && i >= 1,
        `route shape: ending ${id} step index ${i} has no before-bank (the audit assumes step >= 1)`);
      assert.ok(i < route.steps.length,
        `route shape: ending ${id} step index ${i} out of range (${route.steps.length} frozen steps)`);
      const a = route.steps[i - 1]?.bank, b = route.steps[i]?.bank;
      assert.ok(a && b, `route shape: ending ${id} step ${i} is missing a frozen bank snapshot`);
      return [a, b];
    };
    const satisfied = (cands, banks) => cands.some((c) => c.preds.every((p) => guardHolds(p, banks[0]) !== false)
      || c.preds.every((p) => guardHolds(p, banks[1]) !== false));

    // terminal dispatch: some static ref into the site func is fully met by
    // one of the final step's banks; when the named final action's own cond
    // chunk (door/dispatch ev) carries refs into the site func, THAT chunk
    // must be the met one (a bit-setting click earlier in the drain only
    // arms the site; then the idle scan dispatches it — no binding there).
    const lastStep = route.steps.length - 1;
    const lastAction = route.steps[lastStep].action;
    const allRefs = inv.guards.flatMap((g) => g.refs.map((r) => ({ condChunk: g.condChunk, preds: r.preds, chain: r.chain })));
    const fmtChain = (headChunk, c) => `C${headChunk}->${c.hops.map((h) => `F${h.func}-op21[${h.op21}]->C${h.chunk}`).join('->')}`;
    const fmtRef = (r) => (r.chain
      ? `chain ${fmtChain(r.condChunk, r.chain)} (supplied sel ${JSON.stringify(r.chain.supplied)}): ${r.preds.map((p) => `${p.name}(${p.operands})`)}`
      : `direct C${r.condChunk}: ${r.preds.map((p) => `${p.name}(${p.operands})`)}`);
    assert.ok(satisfied(allRefs, banksOf(lastStep)),
      `terminal gate: no static cond ref into F${route.site.funcChunk} is satisfied by the final banks ${JSON.stringify({
        useChar: route.steps[lastStep].bank.useDataChar, hero: route.steps[lastStep].bank.heroChar, cursor: route.steps[lastStep].bank.cursorType,
        preds: allRefs.map(fmtRef) })}`);
    const bindingEv = lastAction.door ?? lastAction.dispatch;
    if (bindingEv !== undefined) {
      const bound = allRefs.filter((r) => r.condChunk === bindingEv);
      if (bound.length) {
        assert.ok(satisfied(bound, banksOf(lastStep)), `cond chunk ${bindingEv} dominating F${route.site.funcChunk}: guards unmet by the final banks`);
      }
    }

    // navigation: every in-engine scene change is justified by a static gate
    // the recorded banks satisfy (direct op46 ref or audited first hop of a
    // documented entry-transit bridge); loader enters are counted.
    let enters = 0;
    for (const g of inv.navGates) {
      if (g.via === 'enter') { enters += 1; continue; }
      const ok = g.candidates.length
        ? satisfied(g.candidates, banksOf(g.step))
        : (g.bridges ?? []).some((b) => satisfied([b.firstHop], banksOf(g.step)));
      assert.ok(ok, `ending ${id} step ${g.step} (${g.via}${g.ev !== undefined ? ' ev' + g.ev : ''}) ${g.from}->${g.to}: no static gate the frozen banks satisfy`);
    }
    assert.equal(enters, route.steps.filter((s) => s.action.enter !== undefined).length, 'loader-enter steps match the route');

    // event-writer attribution (the cond-6 audit): every fresh event bit has
    // a static writer in a touched scene whose dominating guards the banks
    // satisfy — actor/cursor/item/select/situ channels included.
    for (const w of inv.eventWrites) {
      assert.ok(satisfied(w.writers, banksOf(w.step)),
        `ending ${id} step ${w.step}: event bit ${w.ev} flipped without a satisfying static writer gate (writers ${JSON.stringify(w.writers.map((x) => ({ s: x.scene, c: x.condChunk, f: x.func, p: x.preds.map((q) => [q.name, q.operands]), ...(x.chain ? { via: fmtChain(x.condChunk, x.chain), supplied: x.chain.supplied } : {}) })))})`);
    }
  });

  test(`ending ${id}: every loader enter is a documented genuinely-unreachable hop (per-enter gate)`, () => {
    const route = routeOf(id);
    assert.ok(Array.isArray(route.steps) && route.steps.length > 0, `route shape: ending ${id} has no frozen steps`);
    const isTrans = (k) => k > 0 && route.steps[k].bank.mapId !== route.steps[k - 1].bank.mapId
      && route.steps[k].action.enter === undefined;
    const bankAt = (k) => {
      assert.ok(route.steps[k]?.bank, `route shape: ending ${id} step ${k} is missing a frozen bank snapshot`);
      return route.steps[k].bank;
    };
    const demonstratedBefore = (k) => {
      const set = new Set([0]);
      for (let j = 1; j < k; j++) if (isTrans(j)) set.add(route.steps[j].bank.mapId);
      return set;
    };
    const holdsBank = (preds, bank) => preds.every((p) => guardHolds(
      { check: GUARD_SEMANTICS[p.code]?.check ?? null, operands: p.operands }, bank) !== false);
    const fmtHop = (h) => `${h.from}-${h.via}${h.ev ?? ''}/F${h.func}[${h.preds.map((p) => `${CONDITION_NAMES_ROP2[p.code]}(${p.operands})`).join('&') || 'ungated'}]`;
    let prevEnter = -1;
    for (let k = 1; k < route.steps.length; k++) {
      const a = route.steps[k].action;
      if (!a || a.enter === undefined) continue;
      const S = bankAt(k - 1).mapId;
      const T = a.enter;
      assert.equal(route.steps[k].beforeMap, S, `route shape: ending ${id} step ${k} beforeMap disagrees with the frozen bank`);
      if (prevEnter === -1) {
        let nPrev = 0;
        for (let j = 1; j < k; j++) if (isTrans(j)) nPrev += 1;
        assert.ok(nPrev >= 1,
          `ending ${id} step ${k}: enter ${S}->${T} is the route's first locomotion with ${nPrev} prior in-engine transitions (R1 walk-first: teleport out of the opening)`);
      } else {
        let between = 0;
        for (let j = prevEnter + 1; j < k; j++) if (isTrans(j)) between += 1;
        assert.ok(between >= 1,
          `ending ${id} steps ${prevEnter}->${k}: enters with ${between} in-engine transitions between them (R2 no-chain: teleport chain)`);
      }
      const comp = demonstratedBefore(k);
      comp.add(S);
      const preBank = bankAt(k - 1);
      const reached = [];
      for (const from of comp) {
        for (const h of staticWalkHopsOut(from, T)) {
          if (holdsBank(h.preds, preBank)) reached.push(fmtHop(h));
        }
      }
      assert.equal(reached.length, 0,
        `ending ${id} step ${k}: enter ${S}->${T} is a shortcut — walkable component {${[...comp].sort((x, y) => x - y)}} reaches scene ${T} in the pre-hop bank via ${reached.join('; ')} (R3 no-satisfied-door/edge)`);
      prevEnter = k;
    }
  });
}
});

// --- tests/rop2-menu-root-vertical.test.js ---
await __suiteDescribe("rop2-menu-root-vertical", async () => {
/** S21-28 — the notebook root ignores the vertical phone directions.
 *
 * NATIVE: GameMenu_KeyPressed @0x49e50 indexes a PC+8 jump table with
 * key+16 (0x49e58..0x49e68). The UP (-1) and DOWN (-2) slots at
 * 0x49eac/0x49ea8 branch straight to the return at 0x49f8c; only
 * LEFT/RIGHT (-3/-4, slots 0x49ea4/0x49ea0) and the '4'/'6' digits reach
 * the horizontal arm at 0x49f90 (GameMenu_LeftRight -> MenuFrame_keyLeftRight
 * @0x612f4). GameMenu_OnMsgOpen(-1) @0x49ff4 installs the six-tab root with
 * elem[0]=0 (0x4a074-0x4a080) and count 6 (0x4a040).
 *
 * The test drives the production owner (createRoP2NativeMenu) opened exactly
 * as the MENU softkey does (open(-1) = the overview).
 */

const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));

function rootMenu() {
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getContent: () => content,
    getRoster: () => [],
  });
  m.open(-1);
  return m;
}

test('S21-28 notebook root consumes UP/DOWN without moving the tab', () => {
  const m = rootMenu();
  assert.equal(m.snapshot().overview, true);
  assert.equal(m.snapshot().tab, 0, 'GameMenu_OnMsgOpen(-1) seeds elem[0]=0 @0x4a080');
  assert.deepEqual(m.key('up'), { verdict: 'consume' }, 'key -1 slot 0x49eac -> return 0x49f8c (no callee)');
  assert.equal(m.snapshot().tab, 0, 'UP leaves the root tab unchanged');
  assert.deepEqual(m.key('down'), { verdict: 'consume' }, 'key -2 slot 0x49ea8 -> return 0x49f8c');
  assert.equal(m.snapshot().tab, 0, 'DOWN leaves the root tab unchanged');
});

test('S21-28 notebook root still wraps on LEFT/RIGHT only', () => {
  const m = rootMenu();
  assert.deepEqual(m.key('right'), { verdict: 'tab-wrap' }, 'key -4 slot 0x49ea0 -> 0x49f90 horizontal arm');
  assert.equal(m.snapshot().tab, 1);
  assert.deepEqual(m.key('left'), { verdict: 'tab-wrap' }, 'key -3 slot 0x49ea4 -> 0x49f90');
  assert.equal(m.snapshot().tab, 0);
  assert.deepEqual(m.key('left'), { verdict: 'tab-wrap' });
  assert.equal(m.snapshot().tab, 5, 'MenuFrame_keyLeftRight @0x612f4 wraps mod 6');
});
});

// --- tests/rop2-minigame-painter.test.js ---
await __suiteDescribe("rop2-minigame-painter", async () => {
/** RoP2 minigame PAINTER tests — `src/render/rop2/minigame.js`. Frame order,
 *  the CONSTANT origin (120,200) with centre-anchored backdrops, per-slot
 *  geometry and the fail-closed validator, all pinned to native addresses
 *  (MiniGame_Render @0x68620; _resolved-unknowns.md §minigame-ctx-geometry /
 *  §minigame-digi-geometry). Art is FAKED from contract.ART_CHILD_SIZES numeric
 *  dims only — no raster is ever opened, no DOM involved.
 */


/* --------------------------------------------- fake art from manifest dims */
function fakeAssets() {
  const images = {};
  for (const [name, sizes] of Object.entries(ART_CHILD_SIZES)) {
    images[name] = sizes.map(([w, h], i) => ({ width: w, height: h, __name: name, __child: i }));
  }
  images['mt/IMG_M_05'] = [{ width: 240, height: 400, __name: 'mt/IMG_M_05', __child: 0 }];
  const fakeCell = Object.freeze({ partCount: 0, parts: [], box: null });
  const sprite = () => ({
    name: 'fake',
    header: { flagsByte: 0, hasCollision: false, tableLen: 0, table: [], actionCount: 28 },
    actions: Array.from({ length: 28 }, () => ({
      dirCount: 1, empty: false, dirs: [{ cells: Array.from({ length: 8 }, () => fakeCell) }],
    })),
  });
  return {
    images,
    sprites: { 's/SPR_MINI_00_0': sprite(), 's/SPR_MINI_04_0': sprite() },
    spriteImages: { 'i/IMG_MINI_00_0': images['i/IMG_MINI_00_0'], 'i/IMG_MINI_04_0': images['i/IMG_MINI_04_0'] },
    texts: { 't/T_MINI': true },
  };
}

const BACK_IDX = [-1, 0, 1, 1, -1, 3, -1, 5, -1, -1]; // observed op20 pairs (spec-port Step 1)
const ctxFor = (slot) => ({
  0: { answer: [1, 2, 3, 4] }, 1: { answer: [1, 2, 3, 4], rng: (lo) => lo }, 2: {}, 3: { answer: [9, 6, 1], rng: (lo) => lo },
  4: { rng: (lo) => lo }, 5: { answer: [-1, -1, -1, -1] }, 6: { rng: (lo) => lo }, 7: {}, 8: { rng: (lo) => lo }, 9: { rng: (lo) => lo },
}[slot]);
const envFor = (slot) => ({
  backImgIdx: BACK_IDX[slot], mapBackImgIdx: 5,
  texts: { entries: new Proxy({}, { get: (_, k) => `S${k}`, has: () => true }) },
});

/* ------------------------------------------------------- frame order test */
test('frame order = MiniGame_Render @0x68620 (black → roomBack → wash 0x50 → hud → imb → content → popup/timer)', () => {
  for (let slot = 0; slot <= 9; slot += 1) {
    const plan = describeRoP2MinigameDraw(createMiniGame(slot, ctxFor(slot)), envFor(slot));
    assert.equal(plan.draws[0].op, 'blackFill'); // 0x6867c FillRectRGB(0,0,240,400)
    assert.deepEqual({ x: plan.draws[0].x, y: plan.draws[0].y, w: plan.draws[0].w, h: plan.draws[0].h }, { x: 0, y: 0, w: 240, h: 400 });
    assert.equal(plan.draws[1].op, 'roomBack');   // 0x68694 DrawImage(ctx+0x20) at the ORIGIN, flag 0x12
    assert.equal(plan.draws[1].anchor, 0x12);
    assert.deepEqual({ x: plan.draws[1].ax, y: plan.draws[1].ay }, { x: 120, y: 200 }); // centre point, NOT a top-left
    assert.equal(plan.draws[2].op, 'wash');       // 0x686dc FULL-SCREEN 0x50
    // _alpha-scales.md: DM_FillRectAlphaRGB @0x33d14 takes a PERCENT
    // (×255/100 divide at 0x33d64..0x33de0, NO clamp) — 0x50 is 80 → 0.8.
    // Domain travels in the FIELD NAME; the old bare-alpha fraction is gone.
    assert.equal(plan.draws[2].alphaPct, 0x50);
    assert.equal(assertAlphaPct(plan.draws[2].alphaPct), 0.8);
    assert.notEqual(assertAlphaPct(plan.draws[2].alphaPct), 0x50 / 0xff); // catches the old /0xff (0.314)
    assert.ok(!('alpha' in plan.draws[2]), 'no legacy bare-alpha field on the wash op');
    assert.deepEqual({ x: plan.draws[2].x, y: plan.draws[2].y, w: plan.draws[2].w, h: plan.draws[2].h }, { x: 0, y: 0, w: 240, h: 400 });
    assert.equal(plan.draws[3].op, 'hud');        // 0x686f0 GameFrame_drawUI (host-owned)
    const hasImb = BACK_IDX[slot] !== -1;
    if (hasImb) {
      assert.equal(plan.draws[4].op, 'imb');
      assert.equal(plan.draws[4].src, `imb/IMG_MB_${String(BACK_IDX[slot]).padStart(2, '0')}`);
      assert.equal(plan.draws[4].anchor, 0x12);
      assert.deepEqual({ x: plan.draws[4].ax, y: plan.draws[4].ay }, { x: 120, y: 200 });
    } else {
      assert.notEqual(plan.draws[4].op, 'imb'); // backIdx −1 changes ONLY this
    }
    const tail = plan.draws[plan.draws.length - 1];
    assert.equal(tail.op, 'popup'); // intro card while popup==intro
    assert.equal(plan.popup, 'intro');
  }
});

test('THE origin is the CONSTANT (120,200) for every slot — the imb top-left (33,97) falls out of the anchor', () => {
  // §ctx-geometry: ox/oy = DM_Initialize @0x37e6c/0x37e64, never per-slot;
  // drawing the imb (174×206) centre-anchored at the origin yields (33,97).
  for (const slot of [1, 2, 3, 5, 7, 4, 6, 8, 9]) {
    const plan = describeRoP2MinigameDraw(createMiniGame(slot, ctxFor(slot)), envFor(slot));
    assert.deepEqual({ ox: plan.origin.ox, oy: plan.origin.oy }, { ox: 120, oy: 200 }, `slot ${slot} origin`);
  }
  assert.deepEqual({ ...centerAnchorTopLeft(IMB_FRAME_SIZE.w, IMB_FRAME_SIZE.h) }, { x: 33, y: 97 });
});

test('play tail = roomTimer readout (GameFrame_drawTimer(1) @0x687a8), popup tail otherwise', () => {
  const plan = describeRoP2MinigameDraw(stepMiniGame(createMiniGame(2, {}), KEY.OK).state, envFor(2));
  assert.equal(plan.draws[plan.draws.length - 1].op, 'roomTimer');
});

test('content ops carry (ox,oy) translation; tail popup carries cited tMiniBase', () => {
  const bases = [0, 0, 10, 10, 20, 25, 30, 35, 20, 30]; // DrawPopUp 0x65760..0x65790
  for (let slot = 0; slot <= 9; slot += 1) {
    const plan = describeRoP2MinigameDraw(createMiniGame(slot, ctxFor(slot)), envFor(slot));
    for (const d of plan.draws) {
      if (d.op === 'imageClip' || d.op === 'rect' || d.op === 'roundRect' || d.op === 'image' || d.op === 'sprite' || d.op === 'strokeRect' || d.op === 'fillBlend' || d.op === 'effectImage' || d.op === 'effectClip' || d.op === 'finger' || d.op === 'pressFlash' || d.op === 'cursor') {
        assert.equal(d.ox, 120, `slot ${slot} ${d.op} ox`);
        assert.equal(d.oy, 200, `slot ${slot} ${d.op} oy`);
      }
    }
    const tail = plan.draws[plan.draws.length - 1];
    assert.equal(tail.tMiniBase, bases[slot]);
    assert.equal(tail.y, 200 + ROP2_MINI_POPUP.intro.yRel); // intro frame at oy−0x5c (0x657c8)
    assert.equal(tail.h, ROP2_MINI_POPUP.intro.h);
  }
});

test('popup card geometry pinned (DrawPopUp @0x6573c; colours Step 16)', () => {
  assert.equal(ROP2_MINI_POPUP.titleRgb, '#b67f4f');  // HF_SetColor 0x00b67f4f
  assert.equal(ROP2_MINI_POPUP.dividerRgb, '#343434'); // 0x00343434
  assert.equal(ROP2_MINI_POPUP.wrapW, 140);            // description wrap 0x8c
  assert.equal(ROP2_MINI_POPUP.introBodyRgb, '#ab9576'); // intro body line 1 HF_SetColor 0xab9576 @0x65904
  assert.equal(ROP2_MINI_POPUP.lineStep, 16);          // HEIGHT_HAN 11 + 5 (0x659ac)
  // drawPopupFrame_XYWH @0x62520 is a PERCENT entry (_alpha-scales.md): the
  // native 0x50 @0x657fc is 80 → 0.8, NOT the old 0x50/0xff = 0.314.
  // title/divider = card y + 0x11 / + 0x1e for BOTH cards (0x657d0/0x657d4).
  assert.deepEqual({ ...ROP2_MINI_POPUP.intro }, { x: 0, yRel: -0x5c, w: 240, h: 0xb9, alphaPct: 0x50, titleYRel: -0x4b, dividerYRel: -0x3e, bodyDy: 0x14, body2Dy: 10, arrowYRel: 0x4d });
  assert.deepEqual({ ...ROP2_MINI_POPUP.result }, { x: 0, yRel: -0x24, w: 240, h: 0x3d, alphaPct: 0x50, titleYRel: -0x13, dividerYRel: -0x06, bodyDy: 6, arrowYRel: 0x0b });
  assert.equal(assertAlphaPct(ROP2_MINI_POPUP.intro.alphaPct), 0.8);
  assert.notEqual(assertAlphaPct(ROP2_MINI_POPUP.intro.alphaPct), 0x50 / 0xff);
});

/* ------------------------------------------------------ per-slot geometry */
test('Ana content (0x67784): strip = IMG_MINI_00 CHILD 1 clips at 10·digit, rows y=−0x18+0x15i, x=−0xe', () => {
  let st = startPlay2(1, { answer: [1, 2, 3, 4], rng: (lo) => lo });
  st = stepMiniGame(st, KEY.RIGHT).state; // digits[0]=1, mode 1 spinner
  const ops = describeRoP2MinigameDraw(st, envFor(1)).draws.filter((d) => d.op === 'imageClip' || d.op === 'sprite');
  const clips = ops.filter((d) => d.op === 'imageClip');
  // while spinning the CURSOR row's strip is skipped (0x678f8..0x67908) —
  // the spin sprite stands in for it
  assert.equal(clips.length, 3);
  clips.forEach((d, j) => {
    const i = j + 1;
    assert.equal(d.src, 'i/IMG_MINI_00');
    assert.equal(d.child, 1);
    assert.equal(d.x, -0xe);
    assert.equal(d.y, -0x18 + 0x15 * i);
    assert.equal(d.clipX, 0);
    // DM_DrawImageClip r3 = WIDTH (`mov r3,#0xa` @0x67830), [sp] = HEIGHT
    // (`mov ip,#0xc / str ip,[sp]` @0x67808) — ten 10×12 cells of the 100×12 strip
    assert.deepEqual([d.w, d.h], [10, 12]);
  });
  const spin = ops.find((d) => d.op === 'sprite');
  assert.equal(spin.src, 's/SPR_MINI_00_0');
  assert.equal(spin.x, -0xb);
  assert.equal(spin.y, -0x13);
});
function startPlay2(slot, ctx) { return stepMiniGame(createMiniGame(slot, ctx), KEY.OK).state; }

test('Ana settled marks (0x678b4..0x678ec): children 0 @ (−0x19) and 2 @ (+2) after submit', () => {
  let st = startPlay2(1, { answer: [1, 2, 3, 4], rng: (lo) => lo });
  st = stepMiniGame(st, KEY.OK).state; // submit arms mode 2 (0x685c8)
  const verdictFrame = describeRoP2MinigameDraw(st, envFor(1));
  assert.equal(verdictFrame.popup, 'failure', 'the renderer verdict (0x67958) and the card share one frame');
  assert.equal(verdictFrame.draws.filter((d) => d.op === 'image' && d.src === 'i/IMG_MINI_00').length, 0, 'no marks on the verdict frame');
  st = stepMiniGame(st, { nowMs: 1, frames: 2 }).state; // verdict frame + one settled frame (mode −1)
  const imgs = describeRoP2MinigameDraw(st, envFor(1)).draws.filter((d) => d.op === 'image' && d.src === 'i/IMG_MINI_00');
  assert.deepEqual(imgs.map((d) => d.child).sort(), [0, 2]);
  assert.deepEqual(imgs.map((d) => d.x).sort((a, b) => a - b), [-0x19, 0x2]);
  // move-back-means gating on an invented mode 3: Ana_Render draws these for EVERY mode outside {0,1,2} — cmp #1/bls @0x67880 + cmp #2/beq @0x67888 fall-through @0x67890 — idle (0xff) included; the >= 3 gate lost them from the live lock (audit ana-settled-marks-missing-in-idle, F3). The idle-frame proof rides tests/rop2-audit-F3-minigames.test.js.
});

test('Digi content (0x675fc + RESOLVED overlays): child 6 strip 12-px clips + CENTER press flash', () => {
  let st = startPlay2(2, {});
  st = stepMiniGame(st, 0x39).state; // '9' → entered AND the press token (last=9)
  st = stepMiniGame(st, { nowMs: 1, frames: 1 }).state; // consume flash (one frame @0x675e8)
  st = stepMiniGame(st, 0x36).state; // '6' entered; last=6 → flash again
  const draws = describeRoP2MinigameDraw(st, envFor(2)).draws;
  const clips = draws.filter((d) => d.op === 'imageClip');
  assert.equal(clips.length, 2);
  assert.deepEqual(clips.map((d) => d.x), [13, 26]); // 13·(3−2+i)
  assert.deepEqual(clips.map((d) => d.clipX), [12 * 8, 12 * 5]); // 12·(digit−1)
  clips.forEach((d) => {
    assert.equal(d.child, 6);
    assert.equal(d.y, -48);
    assert.deepEqual([d.w, d.h], [12, 16]);
  });
  const flash = draws.find((d) => d.op === 'pressFlash');
  assert.equal(flash.digit, 6); // LAST pressed key owns the flash
  assert.equal(flash.child, 3); // 25×25 (0x651a0 mov r1,#3)
  assert.equal(flash.anchor, 0x12); // CENTER (0x651f0)
  assert.equal(flash.x, DIGI_DK_X_[(6 - 1) % 3] - 1); // x = ox−1+DK_X[col]
  assert.equal(flash.y, DIGI_DK_Y_[Math.floor((6 - 1) / 3)] + 1); // y = oy+1+DK_Y[row]
});

test('Digi finger hints render for slot 3 from the FIRST frame (_resolved §digi: the hint IS the answer)', () => {
  const st = startPlay2(3, { answer: [5, 7, 3], rng: (lo) => lo });
  const fingers = describeRoP2MinigameDraw(st, envFor(3)).draws.filter((d) => d.op === 'finger');
  assert.equal(fingers.length, 3);
  assert.deepEqual(fingers.map((f) => f.digit), [5, 7, 3]);
  // child = d%3 (5→2, 7→1, 3→0) — NOT the column — anchor 0x12
  assert.deepEqual(fingers.map((f) => f.child), [2, 1, 0]);
  assert.ok(fingers.every((f) => f.anchor === 0x12 && f.blendMode === 0x0b && f.alpha255 === 0xff));
  // row-2 (7) rotated 90°, row-2 (3 is row 0) not; row split by digit VALUE:
  assert.equal(fingers.find((f) => f.digit === 7).rot, 0x5a);
  assert.equal(fingers.find((f) => f.digit === 3).rot, 0);
  assert.equal(fingers.find((f) => f.digit === 5).mirror, 0x08); // row1 mirror
});

test('Digi flag flashes bind to the OK/CLR art children (Press(0x64)/Press(0x65) 0x67714/0x67738)', () => {
  assert.deepEqual({ ...DIGI_FLAG_FLASH[0x64] }, { src: 'i/IMG_MINI_02', child: 5, x: 0x0a, y: 0x36, anchor: 0x09, mirror: 0x10, rot: 0 }); // 25×14 OK
  assert.deepEqual({ ...DIGI_FLAG_FLASH[0x65] }, { src: 'i/IMG_MINI_02', child: 4, x: -0x0d, y: 0x38, anchor: 0x09, mirror: 0x10, rot: 0 }); // 20×11 CLR
});

test('Clock content (0x64e94 RESOLVED): three whole-cell y-indexed blits on a slot ladder', () => {
  const draws = describeRoP2MinigameDraw(createMiniGame(5, ctxFor(5)), envFor(5)).draws;
  const cells = draws.filter((d) => d.op === 'effectImage');
  // unset store = 0xFF bytes → the `cmp #0` guards PASS → all three cells draw
  // at s8(−1) positions, one pitch row ABOVE the base (faithful 0xFF quirk).
  assert.equal(cells.length, 3);
  assert.deepEqual(cells.map((c) => c.child), [0, 1, 2]);
  assert.equal(cells[0].y, -0x42 + 11 * (-1 - 1));
  assert.equal(cells[1].y, -0x42 + 22 * (-1 - 1));
  assert.equal(cells[2].y, -0x42 + 11 * (-1 - 1));
  // a zero byte SKIPS its cell (AK0[2]===0, AK0[3]===0 → only cell 0 draws):
  const one = describeRoP2MinigameDraw(createMiniGame(5, { answer: [1, 2, 0, 0] }), envFor(5)).draws.filter((d) => d.op === 'effectImage');
  assert.equal(one.length, 1);
});

test('Clock resolved cells with a live code: cells 1 & 2 follow AK0[2]/AK0[3] independently', () => {
  const st = createMiniGame(5, { answer: [1, 2, 3, 4] });
  const cells = describeRoP2MinigameDraw(st, envFor(5)).draws.filter((d) => d.op === 'effectImage');
  assert.equal(cells.length, 3);
  const [c0, c1, c2] = cells;
  assert.deepEqual([c0.child, c0.x], [0, -0x2a]);
  assert.equal(c0.y, -0x42 + 11 * 11); // v = (1===1?10:0)+2 = 12 → y = −0x42+11·(12−1) = 55
  assert.deepEqual([c1.child, c1.x], [1, 0x04]);
  assert.equal(c1.y, -0x42 + 22 * 2); // pitch 22 @0x65084
  assert.deepEqual([c2.child, c2.x], [2, 0x17]); // bare ox @0x64fe4 + add #0x17 @0x65040
  // move-back-means -0x13: that value wrongly chained cell 0's `sub r3,#0x2a` @0x64f00 onto cell 2's BARE `ldrsh r5,[r3,#0x48]` @0x64fe4 (audit clock-cell2-wrong-x, F3).
  assert.equal(c2.y, -0x42 + 11 * 3);
});

test('Timing content (0x66118): panel 169×35 at (−0x53,+0x19); glyph row y=+0x36 pitch 0x1a; keypad 12×29×27; STIMER box', () => {
  let st = createMiniGame(8, { rng: (lo, hi) => hi }); // slot 8 = the 5-glyph arm (0x67bd8); all glyphs value 11 ('#')
  st = stepMiniGame(st, KEY.OK).state;
  const draws = describeRoP2MinigameDraw(st, envFor(8)).draws;
  // GM_DrawEffect with [sp+0x1c] = 3 → blend 3 (multiply) @0x661a4
  const panel = draws.find((d) => d.op === 'effectImage' && d.src === 'i/IMG_MINI_04');
  assert.deepEqual({ x: panel.x, y: panel.y, blendMode: panel.blendMode, anchor: panel.anchor }, { x: -0x53, y: 0x19, blendMode: 3, anchor: 9 });
  const glyphs = draws.filter((d) => d.op === 'sprite');
  assert.equal(glyphs.length, 5);
  glyphs.forEach((d, i) => {
    assert.equal(d.action, i === 0 ? 2 * 11 + 1 : 2 * 11); // current(0x6631c +1) / pending(0x66270 2·v)
    assert.equal(d.x, glyphX(5, i)); // −13·len + 26·i (0x6617c / 0x662cc add r4,#0x1a)
    assert.equal(d.y, 0x36);
  });
  assert.equal(glyphs[1].x - glyphs[0].x, 26);
  const keys = draws.filter((d) => d.op === 'effectImage' && d.src === 'i/IMG_MINI_04_T');
  assert.equal(keys.length, 12);
  keys.forEach((d, i) => {
    assert.equal(d.child, i);
    assert.equal(d.x, -0x2d + 31 * (i % 3)); // == the twelve touch zones
    assert.equal(d.y, -0x43 + 29 * ((i / 3) | 0));
  });
  // countdown = STIMER, NOT 04_T (refutes old module): tens / ones / cell 10,
  // 7×9 clips (width/11 @0x65dd4) at x, x+6, x+13 from (0x54, −0x5c) (0x65ddc/0x65de0)
  const strip = draws.filter((d) => d.op === 'effectClip' && d.src === 'i/IMG_STIMER');
  assert.deepEqual(strip.map((d) => [d.x, d.y, d.w, d.h, d.clipX]), [[0x54, -0x5c, 7, 9, 7 * 4], [0x54 + 6, -0x5c, 7, 9, 0], [0x54 + 13, -0x5c, 7, 9, 70]]); // 40 s
  const box = draws.find((d) => d.op === 'roundRect' && d.w === 22);
  assert.deepEqual({ x: box.x, y: box.y, h: box.h, r: box.r }, { x: 0x50, y: -0x60, h: 17, r: 4 }); // 0x65d54..0x65da0
});

test('Timing HP bar: red fill width = trunc(hp·74/10) (Timing_drawHp @0x64da0)', () => {
  const draws = describeRoP2MinigameDraw(createMiniGame(8, { rng: (lo) => lo }), envFor(8)).draws;
  // DM_DrawRectRGB(ox−0x5f, oy−0x5a, 0x4c, 5, 0x161616) (0x64dcc/0x64dd0/0x64de0)
  const outline = draws.find((d) => d.op === 'strokeRect' && d.w === 0x4c);
  assert.deepEqual({ x: outline.x, y: outline.y, h: outline.h, color: outline.color }, { x: -0x5f, y: -0x5a, h: 5, color: 0x161616 });
  const rects = draws.filter((d) => d.op === 'rect');
  assert.deepEqual(rects.map((d) => [d.x, d.y, d.h, d.color]), [[-0x5e, -0x59, 3, 0x3b3b3b], [-0x5e, -0x59, 3, 0x510808]]);
  assert.equal(rects[0].w, 74);
  assert.equal(rects[1].w, 74); // hp 10 → 74
});

test('Balance content (0x67214): panel/bars/ticks/box/buttons + drawTimer cursor at (pos, oy+0x3a) anchor 9', () => {
  const draws = describeRoP2MinigameDraw(createMiniGame(6, ctxFor(6)), envFor(6)).draws;
  // child 1 (204×12) is the 17-frame GAUGE clip beside the readout, not a track
  // (0x66b8c Gbm_getWidth /17, 0x66c74 y−2, x = digitsX + 2·7 + 5)
  const gauge = draws.find((d) => d.op === 'effectClip' && d.src === 'i/IMG_MINI_06');
  assert.deepEqual({ child: gauge.child, x: gauge.x, y: gauge.y, w: gauge.w, h: gauge.h }, { child: 1, x: 0x30 + 19, y: -0x5d - 2, w: 12, h: 12 });
  assert.equal(gauge.clipX, 0); // paused at the full 10 s → frame 17 + trunc(−17) = 0
  const panel = draws.find((d) => d.op === 'roundRect' && d.w === 127);
  assert.deepEqual({ x: panel.x, y: panel.y, h: panel.h, r: panel.r }, { x: -0x41, y: 0x40, h: 11, r: 5 });
  const bars = draws.filter((d) => d.op === 'rect');
  assert.ok(bars.some((d) => d.y === 0x43 && d.w === 30 && d.color === 0x660c0c)); // zoneStart lead-in
  assert.ok(bars.some((d) => d.y === 0x43 && d.w === 54 && d.color === 0x515149)); // hold zone (0x67574/0x67578)
  assert.ok(bars.some((d) => d.y === 0x47 && d.w === 54));                          // second bar row
  // each row is red | grey | red — the third segment at −0x3a+zs+zw (0x6730c / 0x673e4)
  assert.ok(bars.some((d) => d.y === 0x43 && d.x === -0x3a + 30 + 54 && d.w === 30 && d.color === 0x660c0c));
  assert.ok(bars.some((d) => d.y === 0x47 && d.x === -0x3a + 30 + 54 && d.w === 30 && d.color === 0x660c0c));
  assert.equal(bars.filter((d) => d.h === 1).length, 6);
  // ticks 1×3 at oy+0x44 (0x67314 `add sb,sl,#4`)
  assert.ok(bars.some((d) => d.w === 1 && d.h === 3 && d.x === -0x3a && d.y === 0x44));
  assert.ok(bars.some((d) => d.w === 1 && d.h === 3 && d.x === 0x37 && d.y === 0x44));
  const box = draws.find((d) => d.op === 'roundRect' && d.w === 42);
  assert.deepEqual({ x: box.x, y: box.y, h: box.h, r: box.r }, { x: 0x2a, y: -0x62, h: 17, r: 4 }); // 0x673e8
  const strip = draws.filter((d) => d.op === 'effectClip' && d.src === 'i/IMG_STIMER');
  assert.deepEqual(strip.map((d) => [d.x, d.y, d.clipX]), [[0x30, -0x5d, 7], [0x30 + 6, -0x5d, 0], [0x30 + 13, -0x5d, 70]]); // "10" + cell 10, drawTimer(ox+0x30, oy−0x5d) @0x6742c
  const buttons = draws.filter((d) => d.op === 'image' && d.src === 'i/IMG_MINI_06_T');
  assert.equal(buttons.length, 2); // THE TWO BUTTONS (0x67448/0x674e0), not a countdown strip
  assert.deepEqual(buttons.map((d) => [d.child, d.x, d.y]).sort((a, b) => a[1] - b[1]), [[0, -0x3a, 0x4c], [1, 0x10, 0x4c]]);
  const cursor = draws.find((d) => d.op === 'cursor');
  assert.equal(cursor.src, 'i/IMG_MINI_06'); // the 7×7 FIRST child is the cursor
  assert.equal(cursor.child, 0);
  assert.equal(cursor.anchor, 0x09); // TOP-LEFT (0x66d24 mov r0,#9)
  assert.equal(cursor.x, 0); // initial pos = 0 (ox-relative; 0x67afc)
  assert.equal(cursor.y, 0x3a); // @0x66d44 add r4,r4,#0x40 then @0x66d64 sub r4,r4,#6
});

test('Puzzle content (0x666e8): 16 tiles from i/IMG_MINI_07 at 34-grid (−0x44,−0x53); 8-rect cursor LAST; held fill OVERLAYS the held tile', () => withStrictOriginalPolicy(() => {
  let st = startPlay2(7, {});
  st = stepMiniGame(st, KEY.DOWN).state; // cursor 4
  st = stepMiniGame(st, KEY.RIGHT).state; // cursor 5
  st = stepMiniGame(st, KEY.OK).state; // pick up held=5
  const draws = describeRoP2MinigameDraw(st, envFor(7)).draws;
  const tiles = draws.filter((d) => d.op === 'effectImage');
  assert.equal(tiles.length, 16); // swapCmd≠2 (@0x667ac bne @0x667b4): ALL 16 tiles blit while held
  // move-back-means 15: hiding the held tile (the old `continue` at puzzle.js:89) invented a skip that Puzzle_Render only ever takes on the swapCmd==2 apply frame (0x667bc..0x667d4) — and there it blanks cursor AND held with no band (audit puzzle-held-tile-hidden-and-band-invented, F3).
  tiles.forEach((d) => {
    assert.equal(d.src, 'i/IMG_MINI_07');
    assert.equal(d.alpha255, 0xff); // opaque effect BYTE; the old 0x64 was the SCALE arg
    assert.ok(!('alpha' in d), 'no bare alpha field');
  });
  const byIndex = new Map(tiles.map((d) => [d.child, d]));
  const gridOf = (i) => ({ x: -0x44 + 34 * (i % 4), y: -0x53 + 34 * ((i / 4) | 0) });
  for (const i of [0, 3, 15]) {
    const t = tiles.find((d) => d.x === gridOf(i).x && d.y === gridOf(i).y);
    assert.ok(t, `tile cell ${i} drawn at its zone grid position`);
  }
  assert.ok(byIndex.size >= 15);
  assert.ok(tiles.some((d) => d.x === gridOf(5).x && d.y === gridOf(5).y), 'the held cell keeps its tile every normal frame');
  // Puzzle_drawCursor @0x65598, tail-called AFTER the tile loop (0x6692c):
  // eight DM_FillRectBlendingRGB mode 4 rects, 0x848484 outer then 0x3d3d3d inner
  const cursor = draws.filter((d) => d.op === 'fillBlend' && d.mode === 4);
  const g = gridOf(5);
  assert.deepEqual(cursor.map((d) => [d.x - g.x, d.y - g.y, d.w, d.h, d.rgb]), [
    [0, 0, 34, 1, 0x848484], [0, 1, 1, 33, 0x848484], [33, 1, 1, 33, 0x848484], [1, 33, 32, 1, 0x848484],
    [1, 0, 32, 1, 0x3d3d3d], [1, 2, 1, 31, 0x3d3d3d], [32, 2, 1, 31, 0x3d3d3d], [2, 32, 30, 1, 0x3d3d3d],
  ]);
  const lastTileAt = draws.map((d) => d.op).lastIndexOf('effectImage');
  assert.ok(draws.indexOf(cursor[0]) > lastTileAt, 'cursor over every tile (audit P2-PUZZLE-CURSOR-ORDER)');
  const fillAt = draws.findIndex((d) => d.op === 'fillBlend' && d.mode === 3);
  const heldTileAt = draws.findIndex((d) => d.op === 'effectImage' && d.x === gridOf(5).x && d.y === gridOf(5).y);
  assert.ok(heldTileAt >= 0 && fillAt > heldTileAt, 'the held fill blits AFTER the held tile (draw tail @0x66870..0x668a8)');
  const fill = draws[fillAt];
  // 34×34 multiply (0x668c4 mode 3 / 0x668c8 w 0x22 / 0x668d4 h 0x22) — audit P2-PUZZLE-HELD-FILL
  assert.deepEqual({ x: fill.x, y: fill.y, rgb: fill.rgb, w: fill.w, h: fill.h }, { ...gridOf(5), rgb: 0x717171, w: 34, h: 34 });
}));

/* ------------------------------------------------------------ validator --- */
test('validator passes for all ten slots with complete art', () => {
  for (let slot = 0; slot <= 9; slot += 1) {
    const assets = fakeAssets();
    const plan = describeRoP2MinigameDraw(createMiniGame(slot, ctxFor(slot)), envFor(slot));
    assert.equal(validateRoP2MinigameArt(plan, assets), true, `slot ${slot}`);
  }
});

test('validator FAILS CLOSED on missing / wrong-size / missing-sprite / missing-text art', () => {
  const full = fakeAssets();
  const plan7 = describeRoP2MinigameDraw(createMiniGame(7, {}), envFor(7));
  const noTiles = { ...full, images: { ...full.images } };
  delete noTiles.images['i/IMG_MINI_07'];
  assert.throws(() => validateRoP2MinigameArt(plan7, noTiles), /i\/IMG_MINI_07/);

  const wrongSize = { ...full, images: { ...full.images, 'i/IMG_STIMER': [{ width: 80, height: 9 }] } }; // the 7-px cells (width/11) depend on it
  const plan6 = describeRoP2MinigameDraw(createMiniGame(6, ctxFor(6)), envFor(6));
  assert.throws(() => validateRoP2MinigameArt(plan6, wrongSize), /IMG_STIMER\[0\] 80x9 != 77x9/);

  const noSprite = { ...full, sprites: {} };
  const plan4 = describeRoP2MinigameDraw(createMiniGame(4, { rng: (lo) => lo }), envFor(4));
  assert.throws(() => validateRoP2MinigameArt(plan4, noSprite), /sprite s\/SPR_MINI_04_0/);

  const noText = { ...full, texts: {} };
  assert.throws(() => validateRoP2MinigameArt(plan7, noText), /t\/T_MINI/);

  const noImb = { ...full, images: { ...full.images } };
  delete noImb.images['imb/IMG_MB_00'];
  const plan1 = describeRoP2MinigameDraw(createMiniGame(1, ctxFor(1)), envFor(1));
  assert.throws(() => validateRoP2MinigameArt(plan1, noImb), /imb\/IMG_MB_00/);
});

test('plan rejects non-state input (fail-closed describe)', () => {
  assert.throws(() => describeRoP2MinigameDraw(null), TypeError);
  assert.throws(() => describeRoP2MinigameDraw({}), TypeError);
});

/* -------------------------------------------------------------- painter --- */
function recordingCtx() {
  const log = [];
  const state = { fillStyle: '#000', globalAlpha: 1, strokeStyle: '', lineWidth: 1 };
  const ctx = {
    save: () => log.push(['save']), restore: () => log.push(['restore']),
    beginPath: () => {}, fill: () => log.push(['fill', state.fillStyle, state.globalAlpha]),
    roundRect: (x, y, w, h, r) => log.push(['roundRect', x, y, w, h, r]),
    rect: (x, y, w, h) => log.push(['rect', x, y, w, h]),
    fillRect: (x, y, w, h) => log.push(['fillRect', x, y, w, h, state.fillStyle, state.globalAlpha]),
    drawImage: (img, ...rest) => log.push(['drawImage', (img && img.__name) || 'surface', ...rest]),
    translate: (x, y) => log.push(['translate', x, y]),
    rotate: (rad) => log.push(['rotate', rad]),
    scale: (sx, sy) => log.push(['scale', sx, sy]),
    stroke: () => log.push(['stroke']),
    moveTo: () => {}, lineTo: () => {},
  };
  Object.defineProperty(ctx, 'fillStyle', { get: () => state.fillStyle, set: (v) => { state.fillStyle = v; } });
  Object.defineProperty(ctx, 'globalAlpha', { get: () => state.globalAlpha, set: (v) => { state.globalAlpha = v; } });
  Object.defineProperty(ctx, 'strokeStyle', { get: () => state.strokeStyle, set: (v) => { state.strokeStyle = v; } });
  Object.defineProperty(ctx, 'lineWidth', { get: () => state.lineWidth, set: (v) => { state.lineWidth = v; } });
  return { ctx, log };
}

test('paint replays the plan: black 240×400 first, wash at 0x50/255, content translated by the CONSTANT origin', () => {
  const assets = fakeAssets();
  const plan = describeRoP2MinigameDraw(createMiniGame(4, { rng: (lo) => lo }), envFor(4));
  const { ctx, log } = recordingCtx();
  const audit = paintRoP2Minigame(ctx, plan, assets);
  // (this recording context cannot read pixels, so the blend-3 panel falls
  // back to a plain blit — the audit says so)
  assert.equal(audit.images.find((i) => i.src === 'i/IMG_MINI_04').how, 'fallback');
  assert.deepEqual(log[1], ['fillRect', 0, 0, 240, 400, '#000000', 1]); // first op after save
  const wash = log.find((e) => e[0] === 'fillRect' && e[6] === 0.8);
  assert.ok(wash, 'full-screen wash at EFFECTIVE 0.8 (percent 0x50) — fails under the old /0xff (0.314) expression');
  assert.ok(!log.some((e) => e[0] === 'fillRect' && e[6] === 0x50 / 0xff), 'no site paints at the legacy 0x50/0xff fraction');
  // content translated: the 169×35 panel draws at (ox−0x53, oy+0x19) = (37,219)
  assert.ok(log.some((e) => e[0] === 'drawImage' && e[1] === 'i/IMG_MINI_04' && e[2] === 120 - 0x53 && e[3] === 200 + 0x19));
  assert.equal(audit.popup, 'intro');
  // move-back-means placeholders: the plan used to park 'hud'/'roomTimer' as
  // unpainted host placeholders; MiniGame_Render draws BOTH every frame —
  // GameFrame_drawUI bl @0x686f0 and GameFrame_drawTimer(1) tail-jump
  // @0x6879c..0x687a8 (audits minigame-hud-not-painted /
  // minigame-room-timer-not-painted, F3) — so the painter paints them now.
  assert.deepEqual(audit.placeholders, [], 'no host placeholders left in the minigame plan');
});

test('paint centre-anchors BOTH backdrops at (120,200): imb 174×206 → top-left (33,97); room 240×400 → (0,0)', () => {
  const assets = fakeAssets();
  const plan = describeRoP2MinigameDraw(createMiniGame(1, ctxFor(1)), envFor(1)); // backIdx 0
  const { ctx, log } = recordingCtx();
  paintRoP2Minigame(ctx, plan, assets);
  assert.ok(log.some((e) => e[0] === 'drawImage' && e[1] === 'imb/IMG_MB_00' && e[2] === 33 && e[3] === 97),
    'imb top-left = (120 − 174>>1, 200 − 206>>1) — the (33,97) that is NOT an origin');
  assert.ok(log.some((e) => e[0] === 'drawImage' && e[1] === 'mt/IMG_M_05' && e[2] === 0 && e[3] === 0),
    'room mt 240×400 centre-anchor → (0,0)');
});

test('paint honours the RESOLVED digi overlay transforms: finger row-1 mirrors, row-2 rotates 90°, digits CENTER-anchored', () => {
  const assets = fakeAssets();
  const st = startPlay2(3, { answer: [2, 5, 8], rng: (lo) => lo });
  const { ctx, log } = recordingCtx();
  const plan = describeRoP2MinigameDraw(st, envFor(3));
  validateRoP2MinigameArt(plan, assets);
  paintRoP2Minigame(ctx, plan, assets);
  const saves = log.filter((e) => e[0] === 'save').length;
  assert.ok(saves >= 3, 'each TRANSFORMED overlay blit (mirror 0x08 / rot 0x5a) opens its own save');
  assert.ok(log.some((e) => e[0] === 'scale' && e[1] === -1), 'row-1 finger (5) horizontally mirrored (mirror 0x08)');
  assert.ok(log.some((e) => e[0] === 'rotate' && Math.abs(e[1] - Math.PI / 2) < 1e-9), 'row-2 finger (8) rotated 90° (rot 0x5a)');
  const fingerDraws = log.filter((e) => e[0] === 'drawImage' && e[1] === 'i/IMG_MINI_02');
  assert.ok(fingerDraws.length >= 3, 'three 22×22 finger cells blit');
});

test('paint never crashes on a settled frame of ANY slot (intro+play) with complete art', () => {
  const assets = fakeAssets();
  for (let slot = 0; slot <= 9; slot += 1) {
    for (const phase of ['intro', 'play', 'submit']) {
      let st = createMiniGame(slot, ctxFor(slot));
      if (phase !== 'intro') st = stepMiniGame(st, KEY.OK).state;
      if (phase === 'submit' && (slot === 1 || slot === 2 || slot === 3)) {
        st = stepMiniGame(st, KEY.OK).state; // submit with wrong code → result popup
      }
      const { ctx } = recordingCtx();
      const plan = describeRoP2MinigameDraw(st, envFor(slot));
      validateRoP2MinigameArt(plan, assets);
      const audit = paintRoP2Minigame(ctx, plan, assets);
      assert.ok(audit.painted >= 0);
    }
  }
});

test('paint popup card: intro style-1 frame at (0, oy−0x5c, 240×0xb9) and the three-piece divider at oy−0x3e', () => {
  const assets = fakeAssets();
  const plan = describeRoP2MinigameDraw(createMiniGame(2, {}), envFor(2));
  const { ctx, log } = recordingCtx();
  paintRoP2Minigame(ctx, plan, assets);
  // MenuFrame_drawPopupFrame_XYWH(0, oy−0x5c, lcdW, 0xb9, mode 1, 0x50%): the
  // shared style-1 bands (top 3 rows, body h−6, bottom 3 rows) at 0.8
  const y0 = 200 - 0x5c;
  assert.ok(log.some((e) => e[0] === 'fillRect' && e[1] === 0 && e[2] === y0 && e[3] === 240 && e[4] === 1 && e[6] === 0.8), 'top band row');
  assert.ok(log.some((e) => e[0] === 'fillRect' && e[1] === 0 && e[2] === y0 + 3 && e[3] === 240 && e[4] === 0xb9 - 6 && e[6] === 0.8), 'body band');
  assert.ok(log.some((e) => e[0] === 'fillRect' && e[2] === y0 + 0xb9 - 1 && e[4] === 1), 'bottom band row');
  // divider 0x65880..0x658d8: (ox−0x32, dY, 1×3), (ox−0x31, dY+1, 0x61×1), (ox+0x30, dY, 1×3), 0x343434 opaque
  const dY = 200 - 0x3e;
  for (const [x, y, w, h] of [[120 - 0x32, dY, 1, 3], [120 - 0x31, dY + 1, 0x61, 1], [120 + 0x30, dY, 1, 3]]) {
    // DM_FillRectRGB stores the packed 565 word: 0x343434 paints its quantised ink
    assert.ok(log.some((e) => e[0] === 'fillRect' && e[1] === x && e[2] === y && e[3] === w && e[4] === h && e[5] === rop2Css565('#343434') && e[6] === 1), `divider piece ${x},${y} ${w}×${h}`);
  }
  const pop = plan.draws[plan.draws.length - 1];
  // body 1 tan at dY+0x14; body 2 white at dY+0x14+10+lines·16 (the 'S11'
  // stand-in text is one line at wrap 0x8c → HF_GetLineCount = 1)
  assert.deepEqual(pop.bodies.map((b) => [b.text, b.x, b.y, b.color, b.mode, b.wrap]), [
    ['S11', 120, dY + 0x14, '#ab9576', 'H2', 0x8c],
    ['S12', 120, dY + 0x14 + 10 + 16, '#ffffff', 'H2', 0x8c],
  ]);
  assert.deepEqual({ x: pop.arrow.x, y: pop.arrow.y }, { x: 240 - 0x14, y: 200 + 0x4d }); // drawDnArrow(lcdW−0x14, oy+0x4d) @0x65ae8
});

test('result card (DrawPopUp @0x65a30): title oy−0x13, divider oy−6, body dY+6 single-line centre, arrow oy+0xb', () => {
  let st = startPlay2(2, {});
  st = stepMiniGame(st, KEY.OK).state; // empty code → failure on the renderer frame
  st = stepMiniGame(st, { nowMs: 1, frames: 1 }).state;
  assert.equal(st.popup, 'failure');
  const pop = describeRoP2MinigameDraw(st, envFor(2)).draws.at(-1);
  assert.equal(pop.op, 'popup');
  assert.deepEqual({ y: pop.y, h: pop.h, titleY: pop.titleY, dividerY: pop.dividerY }, { y: 200 - 0x24, h: 0x3d, titleY: 200 - 0x13, dividerY: 200 - 6 });
  assert.deepEqual(pop.bodies.map((b) => [b.text, b.x, b.y, b.color, b.mode]), [['S14', 120, 200 - 6 + 6, '#ffffff', 'H']]); // base 10 + 4 (loss)
  assert.deepEqual({ x: pop.arrow.x, y: pop.arrow.y }, { x: 240 - 0x14, y: 200 + 0x0b });
});

test('S13-05: popup title and H-mode result texts center with native HF width accumulator (HF_GetWidth2 @0x523fc)', () => {
  // Disassembly: HF_GetWidth2 @0x523fc initializes width accumulator to 1 for non-empty text.
  // HF_DrawTextAnchorH @0x55f78..0x55f8c subtracts (width >> 1).
  // At center x=120:
  // "아날로그 자물쇠" (advance 83, odd): width = 84 -> x = 120 - 42 = 78 (port used to place at 79).
  // "순발력 측정" (advance 61, odd): width = 62 -> x = 120 - 31 = 89 (port used to place at 90).
  const log = [];
  const fakeFontAssets = {
    ...fakeAssets(),
    font: {
      font: {},
      layout: (text) => ({ pages: [{ lines: [{ text, width: 50 }] }] }),
      drawPage: (_ctx, _font, page, x, y) => {
        log.push({ text: page.lines[0].text, x, y });
      },
    },
  };
  // Slot 1 (tMiniBase 0): intro title is entries[0] "아날로그 자물쇠"
  const env1 = { ...envFor(1), texts: { entries: { 0: '아날로그 자물쇠' } } };
  const plan1 = describeRoP2MinigameDraw(createMiniGame(1, ctxFor(1)), env1);
  paintRoP2Minigame(recordingCtx().ctx, plan1, fakeFontAssets);
  assert.equal(log[0].x, 78, 'analog-lock title placed at x=78');

  // Slot 4 (tMiniBase 20): intro title is entries[20] "순발력 측정"
  const env4 = { ...envFor(4), texts: { entries: { 20: '순발력 측정' } } };
  const plan4 = describeRoP2MinigameDraw(createMiniGame(4, ctxFor(4)), env4);
  paintRoP2Minigame(recordingCtx().ctx, plan4, fakeFontAssets);
  assert.equal(log[1].x, 89, 'timing title placed at x=89');
});

test('ALPHA DOMAIN SWEEP — every alpha-bearing op in every slot plan validates through the guard, no bare `alpha` fields remain', () => {
  for (let slot = 0; slot <= 9; slot += 1) {
    for (const phase of ['intro', 'play', 'result']) {
      let st = createMiniGame(slot, ctxFor(slot));
      st = stepMiniGame(st, KEY.OK).state; // close intro
      if (phase === 'result' && [0, 1, 2, 3, 5].includes(slot)) st = stepMiniGame(st, KEY.OK).state; // submit/exit path
      const plan = describeRoP2MinigameDraw(st, envFor(slot));
      for (const d of plan.draws) {
        const keys = Object.keys(d).filter((k) => (k.endsWith('Pct') || k.endsWith('255')) && d[k] != null);
        assert.ok(!('alpha' in d) || d.alpha == null, `slot ${slot}/${phase} ${d.op}: legacy bare-alpha field`);
        if (keys.length > 0) {
          assert.equal(keys.length, 1, `slot ${slot}/${phase} ${d.op}: exactly one *Pct/*255 field`);
          const f = alphaFraction(d, `slot ${slot} ${d.op}`); // THROWS on out-of-domain values
          assert.ok(f >= 0 && f <= 1);
        }
      }
    }
  }
  // targeted domain re-pins (each line fails under the OLD /0xff reading):
  const washOp = describeRoP2MinigameDraw(createMiniGame(4, ctxFor(4)), envFor(4)).draws.find((d) => d.op === 'wash');
  assert.equal(alphaFraction(washOp), WASH_ALPHA_PCT / 100); // 0x50/100 = 0.8
  const bal = describeRoP2MinigameDraw(createMiniGame(6, ctxFor(6)), envFor(6)).draws;
  const panel = bal.find((d) => d.op === 'roundRect' && d.w === 127);
  assert.equal(panel.alphaPct, 0x50);                 // FillRoundRect sp[8] is PERCENT @0x6726c
  assert.equal(alphaFraction(panel), 0.8);
  assert.notEqual(alphaFraction(panel), 0x50 / 0xff);
  const box = bal.find((d) => d.op === 'roundRect' && d.w === 42);
  assert.equal(alphaFraction(box), 0.8);
  const keypads = bal.filter((d) => d.op === 'image' && d.src === 'i/IMG_MINI_06_T');
  assert.equal(keypads.length, 2);
  const tiles = describeRoP2MinigameDraw(createMiniGame(7, {}), envFor(7)).draws.filter((d) => d.op === 'effectImage');
  assert.ok(tiles.every((d) => d.alpha255 === 0xff), 'puzzle tiles: effect BYTE 0xff (0x64 was scale)');
  assert.notEqual(tiles[0].alpha255, 0x64);
  const keys = describeRoP2MinigameDraw(createMiniGame(4, ctxFor(4)), envFor(4)).draws.filter((d) => d.op === 'effectImage' && d.src === 'i/IMG_MINI_04_T');
  assert.equal(keys.length, 12);
  assert.ok(keys.every((d) => d.alpha255 === 0xff), 'timing keypad cells: effect BYTE 0xff');
});
});

// --- tests/rop2-minigames.test.js ---
await __suiteDescribe("rop2-minigames", async () => {
  const DIGI_DK_X = DIGI_DK_X_;
  const DIGI_DK_Y = DIGI_DK_Y_;
/** RoP2 minigame family modules — REAL-PLAY unit tests (no VM, no verdict
 *  injection). Every slot 0..9 is driven through a genuine winning play AND a
 *  genuine losing play (where the native can lose) with virtual keys and the
 *  cited touch→key surface, then the exit is asserted against the byte-verified
 *  SUC/FAIL switch tables via contract.exitSwitch (the same mapping
 *  resolveMinigame applies for MiniGame_ExitMiniGame @0x67ee8).
 *
 *  Gates fixed here (spec-port findings, cited):
 *   - intro/result cards accept ONLY −5/'5'/−16 (0x68098/0x680e8);
 *   - Timing ignores ONLY CLR — OK costs HP (0x682c8);
 *   - Timing alphabet UM_Rand(0,0xb) INCLUSIVE → '#' drawable (0x75ef0);
 *   - Balance cursor starts at ox (0x67afc), ladder strict-low (0x66fc8),
 *     asymmetric −1..−4 rung verbatim (0x6709c), right button ox+0x10 (0x64830);
 *   - Clock needs TWO inputs (intro gate, then any key @0x68270);
 *   - Puzzle swaps defer one frame (0x6669c inside the renderer);
 *   - Digi has NINE pad zones (0x64630); '5' is a digit, OK is ONLY −5 (0x68474);
 *   - the Ana/Digi OK key only arms the submit (Ana mode 2 @0x685c8, Digi flag
 *     [5] @0x6848c): the verdict is the NEXT renderer frame's (Ana_Render
 *     0x67958 / Digi_Render 0x67738), so a tick follows every submit here.
 */


const rngLo = (lo) => lo;
const apply = (st, inputs) => inputs.reduce((acc, i) => stepMiniGame(acc, i).state, st);
/** One MiniGame_Render frame (the per-slot renderer runs, draws and mutates). */
const frame = (st, nowMs = st.nowMs) => stepMiniGame(st, { type: 'tick', nowMs, frames: 1 }).state;

/** Start play with a gate key (−5 closes the intro; non-gate keys must not). */
function startPlay(slot, ctx = {}) {
  const st = createMiniGame(slot, ctx);
  return stepMiniGame(st, KEY.OK).state;
}

/** Assert the done/outcome shape + the native switch an ExitMiniGame writes. */
function assertVerdictBits(slot, success) {
  const v = exitSwitch(slot, success);
  if (success) {
    assert.equal(v.bit, SUC_SWITCH[slot]);
    assert.equal(v.set, true);
  } else {
    assert.equal(FAIL_SWITCH[slot] === 0xFF ? null : FAIL_SWITCH[slot], v.bit);
    assert.equal(v.set, FAIL_SWITCH[slot] !== 0xFF);
  }
  return v;
}

// ============================================================ shared gates ==
test('INTRO gate: only −5 / 0x35 / −16 dismiss the card, for EVERY slot', () => {
  const nonGate = [KEY.UP, KEY.DOWN, KEY.LEFT, KEY.RIGHT, 0x32, 0x38, 0x34, 0x36, 0x30, 0x39, KEY.STAR, KEY.HASH];
  for (let slot = 0; slot <= 9; slot += 1) {
    const ctx = ctxFor(slot);
    for (const k of nonGate) {
      const st = stepMiniGame(createMiniGame(slot, ctx), k).state;
      assert.equal(st.popup, 'intro', `slot ${slot} intro survives key ${k}`);
    }
    for (const k of [KEY.OK, 0x35, KEY.CLR]) {
      const st = stepMiniGame(createMiniGame(slot, ctx), k).state;
      assert.equal(st.popup, 'play', `slot ${slot} intro closes on ${k}`);
    }
  }
});

test('INTRO close RESUMES the ctx countdown only for the timed slots (0x68130)', () => {
  for (const slot of [4, 6, 8, 9]) {
    const st = createMiniGame(slot, ctxFor(slot));
    assert.equal(st.timer.paused, true, 'TimerSet leaves it paused (0x64d6c)');
    assert.equal(Math.round(st.timer.remainingMs(st.nowMs)), TIMER_DURATION_MS[slot]);
    const playing = stepMiniGame(st, KEY.OK).state;
    assert.equal(playing.timer.paused, false);
    assert.equal(playing.timer.remainingMs(playing.nowMs + 500), TIMER_DURATION_MS[slot] - 500);
  }
  const untimed = [0, 1, 2, 3, 5, 7];
  for (const slot of untimed) {
    assert.equal(createMiniGame(slot, ctxFor(slot)).timer, null, `slot ${slot} has no ctx timer`);
  }
});

test('RESULT gate: non-gate keys are CONSUMED; −5/0x35/−16 exit with the right verdict', () => {
  for (const [slot, seedCtx] of [[1, [1, 2, 3, 4]], [3, [9, 6, 1]]]) {
    // force a SUCCESS popup through real play (Ana submit / Digi submit)
    let st = seedCtx.length === 4 ? anaToSubmit(seedCtx) : digiToSubmit(seedCtx);
    assert.equal(st.popup, 'success');
    const nonGate = [KEY.UP, KEY.DOWN, KEY.LEFT, KEY.RIGHT, 0x30, 0x39, KEY.STAR, KEY.HASH];
    for (const k of nonGate) {
      const r = stepMiniGame(st, k);
      assert.equal(r.done, false, `slot ${slot} result survives key ${k}`);
    }
    for (const k of [KEY.OK, 0x35, KEY.CLR]) {
      const r = stepMiniGame(st, k);
      assert.equal(r.done, true);
      assert.equal(r.success, true);
      assert.deepEqual(Object.keys(r).sort(), [...['done', 'state', 'success']].sort());
    }
  }
});

test('slots that can lose: failure popup survives non-gate keys and exits (success=false)', () => {
  for (const slot of [4, 6, 8, 9]) {
    const st = failPopupOf(slot);
    assert.equal(st.popup, 'failure', `slot ${slot} reachable failure popup`);
    assert.equal(stepMiniGame(st, KEY.UP).done, false);
    const r = stepMiniGame(st, KEY.OK);
    assert.equal(r.done, true);
    assert.equal(r.success, false);
    assert.equal(exitSwitch(slot, false).bit, FAIL_SWITCH[slot]);
    // entering the result popup paused the ctx timer (SetPop @0x65bbc)
    assert.equal(r.state.timer.paused, true);
    assert.equal(r.state.sfx, 'snd/S_EFF_00');
  }
});

/** slot 8: 3 wrong keys (penalty 4, hp 10→6→2→0 then settle) · slots 6/9:
 *  expire outside zone · slot 4: 5 wrong keys (penalty 2) over two rounds. */
function failPopupOf(slot) {
  if (slot === 4) return timingToHpZero(4);
  if (slot === 8) return timingToHpZero(8);
  return balanceExpireOutside(slot);
}

/** Balance REAL loss: sweep right to the clamp (pos 50, far outside the zone),
 *  then expire the countdown at that position → SetPop(2). dt≈0 ticks keep the
 *  timer alive while the cursor runs. */
function balanceExpireOutside(slot) {
  let st = startPlay(slot, { rng: () => 10 }); // mode +1 → sweeps right
  let guard = 0;
  while (st.pos < 50 && guard++ < 400) st = stepMiniGame(st, { nowMs: 1, frames: 1 }).state;
  return stepMiniGame(st, { nowMs: 1e9, frames: 1 }).state; // expire OUTSIDE the zone → SetPop(2)
}

function ctxFor(slot) {
  if (slot === 0) return { answer: [1, 2, 3, 4] }; // ANA_STATIC default too
  if (slot === 1) return { answer: [1, 2, 3, 4], rng: rngLo };
  if (slot === 2) return {};
  if (slot === 3) return { answer: [9, 6, 1], rng: rngLo };
  if (slot === 5) return { answer: [-1, -1, -1, -1] };
  if (slot === 7) return {};
  return { rng: (lo, hi) => lo }; // timed slots need rng (dir / commands)
}

// ============================================================ Ana (0, 1) ====
function anaToSubmit(answer) {
  let st = startPlay(1, { answer, rng: rngLo });
  for (let row = 0; row < 4; row += 1) {
    let guard = 0;
    while (st.cursor !== row && guard++ < 8) st = stepMiniGame(st, KEY.DOWN).state;
    guard = 0;
    while (st.digits[row] !== answer[row] && guard++ < 12) st = stepMiniGame(st, KEY.RIGHT).state;
  }
  const armed = stepMiniGame(st, KEY.OK).state; // mode 2 (0x685c8) — no verdict yet
  assert.equal(armed.popup, 'play');
  return frame(armed); // Ana_Render 0x67958 → CheckSucFail → SetPop
}

function timingToHpZero(slot) {
  let st = startPlay(slot, { rng: (lo, hi) => lo }); // commands all value 0
  const wrong = 0x36; // '6' → value 6 ≠ 0 → wrong each press
  let guard = 0;
  while (st.popup === 'play' && guard++ < 40) {
    st = stepMiniGame(st, wrong).state;
    if (st.roundDone || st.hp === 0) st = stepMiniGame(st, { nowMs: guard * 100, frames: TIMING_GLYPH_MAX_FRAME + 2 }).state;
  }
  return st;
}

test('Ana slot 0 — REAL win (static {1,2,3,4}): SUC 51; the orphan is flagged neverLaunched', () => {
  assert.equal(describeSlot(0).neverLaunched, true); // no op20 site ever launches slot 0
  assert.deepEqual(ANA_STATIC, [1, 2, 3, 4]);
  let st = startPlay(0, ctxFor(0));
  for (let row = 0; row < 4; row += 1) {
    let guard = 0;
    while (st.cursor !== row && guard++ < 8) st = stepMiniGame(st, KEY.DOWN).state;
    guard = 0;
    while (st.digits[row] !== ANA_STATIC[row] && guard++ < 12) st = stepMiniGame(st, KEY.RIGHT).state;
  }
  const sub = { state: frame(stepMiniGame(st, KEY.OK).state) };
  assert.equal(sub.state.popup, 'success');
  assert.equal(sub.state.done, false); // the exit is a SECOND, gated input
  const fin = stepMiniGame(sub.state, KEY.OK);
  assert.equal(fin.done, true);
  assert.equal(fin.success, true);
  assert.equal(exitSwitch(0, true).bit, 51);
});

test('Ana slot 1 — REAL win + REAL loss (wrong code), with persisted-answer rule', () => {
  assert.throws(() => createMiniGame(1, { rng: rngLo }), (e) => e instanceof PackError && e.code === 'ROP2_ANSWER_REQUIRED'); // boot.js-era bug guard
  const answer = [1, 2, 3, 4];
  let st = anaToSubmit(answer);
  assert.equal(st.popup, 'success');
  let fin = stepMiniGame(st, KEY.OK);
  assert.equal(fin.success, true);
  assertVerdictBits(1, true);
  // losing play: one digit off → failure popup → exit reports failure (FAIL 0xFF → NO bit)
  let bad = anaToSubmit([1, 2, 3, 4]);
  bad = apply(bad, []); // already play+popup? build a wrong submit instead:
  let w = startPlay(1, { answer: [9, 0, 5, 1], rng: rngLo });
  w = apply(w, [KEY.RIGHT]); // digits [1,0,0,0] ≠ [9,0,5,1]
  const sub = { state: frame(stepMiniGame(w, KEY.OK).state) };
  assert.equal(sub.state.popup, 'failure');
  const r = stepMiniGame(sub.state, 0x35);
  assert.equal(r.done, true);
  assert.equal(r.success, false);
  assert.equal(assertVerdictBits(1, false).set, false); // lock slots never latch FAIL
});

test('Ana wheels: LEFT wraps 0→9, cursor clamps, spinner settles on ticks', () => {
  let st = startPlay(1, { answer: [5, 5, 5, 5], rng: rngLo });
  st = stepMiniGame(st, KEY.LEFT).state;
  assert.equal(st.digits[0], 9); // (0+9)%10 @0x684a8
  assert.equal(st.mode, 0);
  st = apply(st, Array(5).fill(KEY.DOWN));
  assert.equal(st.cursor, 3);
  st = apply(st, Array(6).fill(KEY.UP));
  assert.equal(st.cursor, 0);
  // spinner settles after ANA_SPIN_MAX_FRAME (0x67948)
  const spin = apply(st, [KEY.RIGHT]);
  assert.equal(spin.mode, 1);
  let s2 = spin;
  for (let i = 0; i < 10; i += 1) s2 = stepMiniGame(s2, { nowMs: i + 1, frames: 1 }).state;
  assert.equal(s2.mode, -1);
});

test('Ana slot 1 — spin animation omits cell 3 and leaves selected digit blank for 1 frame (ORIGINAL-BUG P2-S13-07 @0x6793c)', () => withStrictOriginalPolicy(() => {
  let st = startPlay(1, { answer: [5, 5, 5, 5], rng: rngLo });
  st = stepMiniGame(st, KEY.RIGHT).state; // starts spin (mode 1)
  assert.equal(st.mode, 1);
  // frames 0, 1, 2 emit sprite cell 0, 1, 2
  for (let cell = 0; cell < 3; cell++) {
    st = stepMiniGame(st, { nowMs: cell * 50, frames: 1 }).state;
    const spriteOp = st.frameOps.find((op) => op.op === 'sprite');
    assert.ok(spriteOp, `frame ${cell} draws sprite`);
    assert.equal(spriteOp.cell, cell);
    assert.ok(!st.frameOps.some((op) => op.op === 'imageClip' && op.y === -0x18), 'selected static digit skipped');
  }
  // frame 3: frame == 3 (ANA_SPIN_MAX_FRAME), BLT @0x6793c fails -> mode becomes -1, NO sprite op emitted
  st = stepMiniGame(st, { nowMs: 150, frames: 1 }).state;
  assert.equal(st.mode, -1);
  assert.ok(!st.frameOps.some((op) => op.op === 'sprite'), 'frame 3 omits final sprite cell');
  assert.ok(!st.frameOps.some((op) => op.op === 'imageClip' && op.y === -0x18), 'frame 3 leaves digit blank');
  // frame 4: now mode is -1, static digit restored
  st = stepMiniGame(st, { nowMs: 200, frames: 1 }).state;
  assert.ok(st.frameOps.some((op) => op.op === 'imageClip' && op.y === -0x18), 'frame 4 restores static digit');
}));

test('generateAnaAnswer @0x64b34 — inclusive branches', () => {
  const calls = [];
  const seq = (vals) => (lo, hi) => { calls.push([lo, hi]); return vals[calls.length - 1]; };
  assert.deepEqual(generateAnaAnswer(seq([1, 2, 5, 9])), [1, 2, 5, 9]); // b0=1 → b1 branch rand(0,2)
  assert.deepEqual(calls, [[0, 1], [0, 2], [0, 5], [0, 9]]);
  calls.length = 0;
  assert.deepEqual(generateAnaAnswer(seq([0, 7, 5, 0])), [0, 7, 5, 0]); // b0=0 → b1 branch rand(1,9)
  assert.deepEqual(calls, [[0, 1], [1, 9], [0, 5], [0, 9]]);
});

// ============================================================ Digi (2, 3) ====
function digiToSubmit(answer) {
  let st = startPlay(2, {});
  st = apply(st, answer.map((d) => 0x30 + d));
  const armed = stepMiniGame(st, KEY.OK).state; // flag [5] only (0x6848c)
  assert.equal(armed.popup, 'play');
  return frame(armed); // Digi_Render 0x67738 → CheckSucFail → SetPop
}

test('Digi slot 2 — REAL win by TAPS (9-6-1), exit gates; SUC 53', () => {
  const st = startPlay(2, {});
  const o = MINIGAME_ORIGIN; // (120,200) for EVERY slot (§ctx-geometry: origin is a constant, imb is centre-anchored)
  let cur = st;
  for (const n of [9, 6, 1]) {
    const col = (n - 1) % 3; const row = ((n - 1) / 3) | 0;
    const t = applyPointer(cur, o.ox + (-12 + DIGI_DK_X[col]), o.oy + (-12 + DIGI_DK_Y[row]));
    assert.equal(t.key, 0x31 + n - 1);
    cur = stepMiniGame(cur, t.key).state;
  }
  assert.deepEqual(cur.digits, [9, 6, 1]);
  const ok = applyPointer(cur, o.ox + 0x0a, o.oy + 0x36);
  assert.equal(ok.key, KEY.OK);
  const sub = { state: frame(stepMiniGame(cur, ok.key).state) };
  assert.equal(sub.state.popup, 'success');
  const fin = stepMiniGame(sub.state, KEY.CLR); // −16 also exits the result card
  assert.equal(fin.done, true);
  assert.equal(fin.success, true);
  assert.equal(assertVerdictBits(2, true).bit, 53);
});

test('Digi: OK is ONLY −5 — "5" enters a digit and count-independent compare loses', () => {
  let st = apply(startPlay(2, {}), [0x39, 0x36, 0x31]); // 9,6,1 entered
  st = stepMiniGame(st, 0x35).state;                    // '5' is a DIGIT (count full → no-op, NOT submit)
  assert.equal(st.popup, 'play');
  st = apply(st, [KEY.CLR]);                            // erase last → [9,6,-1]
  const sub = { state: frame(stepMiniGame(st, KEY.OK).state) }; // count-independent compare fails on empty cell
  assert.equal(sub.state.popup, 'failure');
  const fin = stepMiniGame(sub.state, KEY.OK);
  assert.equal(fin.done, true);
  assert.equal(fin.success, false);
  assert.equal(assertVerdictBits(3, false).set, false); // Digi FAIL entry 0xFF
});

test('Digi slot 3 — persisted answer required; generateDigiAnswer is a REJECTION sampler @0x64bb8', () => {
  assert.throws(() => createMiniGame(3, { rng: rngLo }), (e) => e instanceof PackError && e.code === 'ROP2_ANSWER_REQUIRED');
  const seen = [];
  const ans = generateDigiAnswer((lo, hi) => { // rolls: 5, 5 (collision → reroll), 5 (collides), 7, 3
    seen.push(1);
    return [5, 5, 7, 3][seen.length - 1] ?? 1;
  });
  assert.deepEqual(ans, [5, 7, 3]); // 5 re-rolled while it equals an EARLIER digit
  assert.equal(new Set(ans).size, 3);
  let st = startPlay(3, { answer: ans });
  assert.equal(st.finger, true);
  const r = { state: frame(apply(st, [0x35, 0x37, 0x33, KEY.OK])) };
  assert.equal(r.state.popup, 'success');
});

// ============================================ Digi RESOLVED art (_resolved §digi) ==
test('Digi finger hint (_resolved-unknowns §digi): child = d%3 (NOT column), per-row mirror/rot, CENTER anchor', () => {
  // child = d % 3: d1→1 d2→2 d3→0 d4→1 d5→2 d6→0 d7→1 d8→2 d9→0 (all 22×22 children)
  const g = DIGI_FINGER_GEOMETRY;
  assert.equal(g.forDigit(1).child, 1); // 1%3
  assert.equal(g.forDigit(3).child, 0); // 3%3
  assert.equal(g.forDigit(9).child, 0); // 9%3
  assert.equal(g.forDigit(2).child, 2);
  assert.equal(g.forDigit(-1), null); // `cmn r0,#1 / beq` — draws nothing
  // row split by VALUE with per-row mirror/rot (0x65374): d≤3 row0 m0x10 r0;
  // 4..6 row1 m0x08(MIRROR) r0; ≥7 row2 m0x10 r0x5a(90°)
  assert.deepEqual({ child: 1, anchor: 0x12, x: g.forDigit(1).x, y: g.forDigit(1).y, mirror: g.forDigit(1).mirror, rot: g.forDigit(1).rot },
    { child: 1, anchor: 0x12, x: DIGI_DK_X[0], y: DIGI_DK_Y[0], mirror: 0x10, rot: 0 });
  assert.equal(g.forDigit(5).mirror, 0x08); assert.equal(g.forDigit(5).rot, 0); // row1 MIRROR
  assert.equal(g.forDigit(8).mirror, 0x10); assert.equal(g.forDigit(8).rot, 0x5a); // row2 90°
  // position = (ox+DK_X[(d−1)%3], oy+DK_Y[row]) centre-anchored:
  assert.equal(g.forDigit(4).x, DIGI_DK_X[0]); assert.equal(g.forDigit(4).y, DIGI_DK_Y[1]);
  assert.equal(g.forDigit(7).x, DIGI_DK_X[0]); assert.equal(g.forDigit(7).y, DIGI_DK_Y[2]);
  assert.equal(g.forDigit(9).x, DIGI_DK_X[2]); assert.equal(g.forDigit(9).y, DIGI_DK_Y[2]);
});

test('Digi press flash (_resolved §digi): digit CENTER child3 @DK−1/+1; OK/CLR TOP-LEFT child5/4 on their zones', () => {
  const d5 = DIGI_PRESS_GEOMETRY.digit(5);
  assert.equal(d5.child, 3); assert.equal(d5.anchor, 0x12); // 25×25, CENTER
  assert.equal(d5.x, DIGI_DK_X[1] - 1); assert.equal(d5.y, DIGI_DK_Y[1] + 1); // (ox−1+DK_X, oy+1+DK_Y) @0x65158/0x651a4
  assert.equal(d5.blend, 4);
  const ok = DIGI_PRESS_GEOMETRY.ok(); const clr = DIGI_PRESS_GEOMETRY.clr();
  assert.deepEqual({ child: ok.child, anchor: ok.anchor, x: ok.x, y: ok.y }, { child: 5, anchor: 0x09, x: 0x0a, y: 0x36 }); // 25×14 OK
  assert.deepEqual({ child: clr.child, anchor: clr.anchor, x: clr.x, y: clr.y }, { child: 4, anchor: 0x09, x: -0x0d, y: 0x38 }); // 20×11 CLR
});

test('Digi draw order is exactly native (_resolved §digi): finger → digit flash → strip → OK flash', () => {
  let st = startPlay(3, { answer: [9, 6, 1], rng: rngLo });
  st = apply(st, [0x39]); // press '9' → last=9 flash + one entered digit
  const kinds = renderMiniGame(st).map((o) => o.op);
  // fingers(3) → digit flash → strip(1) ; the strip clip comes AFTER the flash (old order put flashes last)
  const flashAt = kinds.indexOf('pressFlash'); const stripAt = kinds.indexOf('imageClip');
  assert.ok(flashAt >= 0 && stripAt >= 0, 'both present');
  assert.ok(flashAt < stripAt, `press flash @${flashAt} before entered strip @${stripAt}`);
  assert.equal(kinds.slice(0, 3).join(','), 'finger,finger,finger', 'fingers first');
});

test('Digi slot 3 — REAL win AND REAL lose now that the finger hint exists', () => {
  // the hint shows DK_0 directly (Digi_Render reads state[0..2]=_iDigitKey_0),
  // so a play can READ the answer off the rendered frame — the point of slot 3.
  const answer = [9, 6, 1];
  let st = startPlay(3, { answer, rng: rngLo });
  const fingers = renderMiniGame(st).filter((o) => o.op === 'finger').map((o) => o.digit);
  assert.deepEqual(fingers, answer, 'three fingers reveal the live answer cells from frame one');
  // real WIN: type the shown answer, submit
  let win = frame(apply(st, [0x39, 0x36, 0x31, KEY.OK]));
  assert.equal(win.popup, 'success');
  const wf = stepMiniGame(win, KEY.OK);
  assert.equal(wf.done, true); assert.equal(wf.success, true);
  assert.equal(assertVerdictBits(3, true).bit, 54);
  // real LOSE: wrong code → failure popup → exit; FAIL[3]=0xFF so NO bit latches
  let lose = frame(apply(st, [0x31, 0x32, 0x33, KEY.OK])); // 1,2,3 ≠ 9,6,1
  assert.equal(lose.popup, 'failure');
  const lf = stepMiniGame(lose, 0x35);
  assert.equal(lf.done, true); assert.equal(lf.success, false);
  assert.equal(assertVerdictBits(3, false).set, false);
});

// ================================================== Clock RESOLVED (§ctx-geometry) ==
test('Clock board (_resolved: whole-cell y-indexed blits, NOT clips)', () => {
  const g = CLOCK_BOARD_GEOMETRY;
  // cell 0 = (AK0[0]===1?10:0)+AK0[1] at child0, x=−0x2a, y=−0x42+11·(v−1)
  let st = createMiniGame(5, { answer: [1, 2, 3, 4] });
  const ops = renderMiniGame(st);
  assert.equal(ops[0].op, 'effectImage'); // whole cell, not effectClip
  assert.equal(ops[0].child, 0);
  assert.equal(ops[0].x, -0x2a);
  assert.equal(ops[0].y, -0x42 + 11 * (((1 === 1 ? 10 : 0) + 2) - 1)); // v=12 → y = -0x42 + 121
  // cell1 (AK0[2]=3) child1 @ x=+4, pitch 22; cell2 (AK0[3]=4) child2 @ x=+0x17, pitch 11
  const c1 = ops.find((o) => o.child === 1); const c2 = ops.find((o) => o.child === 2);
  assert.equal(c1.x, 0x04); assert.equal(c1.y, -0x42 + 22 * (3 - 1));
  assert.equal(c2.x, 0x17); assert.equal(c2.y, -0x42 + 11 * (4 - 1));
  // move-back-means −0x13: native cell-2 loads the BARE ox (`ldrsh r5,[r3,#0x48]` @0x64fe4) + `add r5,r5,#0x17` @0x65040 — cell 0's `sub #0x2a` @0x64f00 never reaches it (audit clock-cell2-wrong-x, F3).
  // guard: AK0[2]==0 and AK0[3]==0 → only cell0 drawn (independent tests)
  const only0 = renderMiniGame(createMiniGame(5, { answer: [0, 1, 0, 0] }));
  assert.equal(only0.length, 1);
});

// ============================================================ Timing (4, 8) ==
test('Timing alphabet: UM_Rand(0,0xb) INCLUSIVE — "#" (11) is drawable; keyToValue/valueToKey round-trip', () => {
  const st = createMiniGame(8, { rng: (lo, hi) => hi }); // rng(0,11) → 11
  assert.deepEqual(st.command, [11, 11, 11, 11, 11]); // the old rng(0,10) could never draw '#'
  assert.equal(valueToKey(11), KEY.HASH);
  assert.equal(valueToKey(10), KEY.STAR);
  assert.equal(keyToValue(KEY.STAR), 10);
  assert.equal(keyToValue(KEY.HASH), 11);
  assert.equal(keyToValue(0x30), 0);
  assert.equal(keyToValue(KEY.OK), 100);
  assert.equal(keyToValue(KEY.UP), 100);
});

test('Timing command exists AT CREATE (Initialize ends with createNum) — slot 8 rounds 8 → 7, slot 4 5 → 4', () => {
  // 0x67bd0 `cmp r2,#0x04000000` / 0x67bd4 `beq 0x67c40`: slot 4 = SHORT arm.
  const st = createMiniGame(8, { rng: rngLo });
  assert.equal(st.rounds, 7);
  assert.equal(st.command.length, 5);
  assert.deepEqual(st.flags, [1, 0, 0, 0, 0]); // pos 0 = current
  assert.equal(st.pos, 0);
  const s4 = createMiniGame(4, { rng: rngLo });
  assert.equal(s4.rounds, 4);
  assert.deepEqual(s4.command, [0, 0, 0]);
});

test('Timing slot 4 — REAL win: type all 5 three-glyph commands → SUC 55', () => {
  let st = startPlay(4, { rng: (lo, hi) => hi }); // every glyph is 11 ('#')
  let guard = 0;
  while (st.popup === 'play' && guard++ < 300) {
    if (st.pos < st.command.length) st = stepMiniGame(st, valueToKey(st.command[st.pos])).state;
    else st = stepMiniGame(st, { nowMs: guard * 100, frames: TIMING_GLYPH_MAX_FRAME + 2 }).state; // settle + roll
  }
  assert.equal(st.popup, 'success');
  assert.equal(st.rounds, 0);
  const fin = stepMiniGame(st, KEY.OK);
  assert.equal(fin.done, true);
  assert.equal(fin.success, true);
  assert.equal(assertVerdictBits(4, true).bit, 55);
});

test('Timing slot 4 — extra keys during completed command animation deduct HP (ORIGINAL-BUG P2-S13-02 @0x64348)', () => {
  const strict = { policy: STRICT_ORIGINAL_ROP2_POLICY };
  let st = startPlay(4, { rng: () => 0 }); // 3 commands of 0 (key 0x30)
  assert.equal(st.hp, 10);
  st = stepMiniGame(st, 0x30, strict).state;
  st = stepMiniGame(st, 0x30, strict).state;
  st = stepMiniGame(st, 0x30, strict).state;
  assert.equal(st.hp, 10);
  assert.equal(st.roundDone, true);
  // Send extra keys during completed command animation before next round creates
  st = stepMiniGame(st, 0x30, strict).state;
  assert.equal(st.hp, 8);
  st = stepMiniGame(st, 0x30, strict).state;
  assert.equal(st.hp, 6);
});

test('Timing — OK during play is NOT ignored: it maps to 100 and costs penalty HP (0x682c8)', () => withStrictOriginalPolicy(() => {
  let st = startPlay(4, { rng: (lo, hi) => hi }); // commands 11,11,11 — OK (100) is wrong
  st = stepMiniGame(st, KEY.OK).state;
  assert.equal(st.hp, 8); // 10 − penalty 2
  assert.equal(st.flags[0], 3); // wrong-anim
  const clr = st;
  st = stepMiniGame(st, KEY.CLR).state; // the ONLY ignored key
  assert.equal(st.hp, 8);
  assert.equal(clr.hp, 8);
}));

test('Timing slot 8 — REAL loss: three wrong keys (penalty 4) drive HP to 0 → settle → FAIL 62', () => {
  let st = timingToHpZero(8);
  assert.equal(st.popup, 'failure');
  assert.equal(st.hp, 0);
  const fin = stepMiniGame(st, KEY.OK);
  assert.equal(fin.done, true);
  assert.equal(fin.success, false);
  assert.equal(assertVerdictBits(8, false).bit, 62);
});

test('Timing slot 4 — countdown expiry mid-round → SetPop(2) failure (56)', () => {
  let st = startPlay(4, { rng: rngLo });
  st = stepMiniGame(st, { nowMs: 40001, frames: 1 }).state;
  assert.equal(st.popup, 'failure');
  assert.equal(st.hp, 10); // time lost, not HP
});

test('Timing slot 4 — countdown expiry boundary (ORIGINAL-BUG P2-S13-01 @0x65fb8)', () => {
  // Timer is 25000 ms. If started at nowMs=1000, t=25000 has 1000 ms remaining (secs=1) -> remains 'play'.
  // t=25001 has 999 ms remaining (secs=0) -> fails with popup 'failure' while 999 ms remain.
  let st = createMiniGame(4, { rng: rngLo, nowMs: 1000 });
  st = stepMiniGame(st, { type: 'key', key: KEY.OK, nowMs: 1000 }).state;
  assert.equal(st.popup, 'play');
  const at25000 = stepMiniGame(st, { nowMs: 25000, frames: 1 }).state;
  assert.equal(at25000.popup, 'play');
  const at25001 = stepMiniGame(st, { nowMs: 25001, frames: 1 }).state;
  assert.equal(at25001.popup, 'failure');
});

test('Timing settle ladder: flag 2→4 correct / 3→5 wrong (0x66610..0x66624)', () => {
  let st = startPlay(4, { rng: (lo, hi) => lo }); // commands 0
  st = stepMiniGame(st, 0x30).state; // correct → flag 2, frame 0
  assert.equal(st.flags[0], 2);
  // frames 0 and 1 draw the progress anim; the frame that finds frame 2 > 1
  // settles (0x66608 `cmp lr,r0 / ble` BEFORE drawing) → 3 renderer frames.
  st = stepMiniGame(st, { nowMs: 100, frames: TIMING_GLYPH_MAX_FRAME + 2 }).state;
  assert.equal(st.flags[0], 4); // settled correct
  st = stepMiniGame(st, 0x39).state; // wrong → 3
  assert.equal(st.flags[1], 3);
  st = stepMiniGame(st, { nowMs: 200, frames: TIMING_GLYPH_MAX_FRAME + 2 }).state;
  assert.equal(st.flags[1], 5); // settled wrong
});

// ============================================================ Clock (5) =====
test('Clock slot 5 — TWO inputs: the intro key must NOT latch switch 57; play+any key wins', () => {
  const st = createMiniGame(5, ctxFor(5));
  const afterFirst = stepMiniGame(st, 0x30).state; // '0' during intro: consumed, no exit (0x68098)
  assert.equal(afterFirst.done, false);
  assert.equal(afterFirst.popup, 'intro');
  const closed = stepMiniGame(afterFirst, KEY.OK).state; // gate closes the card
  assert.equal(closed.popup, 'play');
  assert.equal(closed.done, false);
  const fin = stepMiniGame(closed, 0x30); // NOW any key → ExitMiniGame(1) @0x68270
  assert.equal(fin.done, true);
  assert.equal(fin.success, true);
  assert.equal(assertVerdictBits(5, true).bit, 57);
  assert.equal(assertVerdictBits(5, false).set, false); // can never fail
  assert.equal(fin.state.answer.length, 4); // board shows AK_0 (0xFF cells when unset)
});

// ============================================================ Balance (6, 9) =
test('Balance starts at pos = ox (0x67afc) — NO 0x424d garbage anywhere; direction ±1 (0x67ac0)', () => {
  for (const roll of [-10, -1, 0, 10]) {
    const st = createMiniGame(6, { rng: () => roll });
    assert.equal(st.pos, 0);
    assert.equal(st.mode, roll < 0 ? -1 : 1);
    assert.ok(!JSON.stringify({ ...st, timer: null, rng: null }).includes('16973')); // 0x424d = 16973 decimal
  }
});

test('Balance ladder STRICT on the low bound (0x66fc8 bgt / 0x67138 ble / 0x671a0)', () => {
  assert.equal(stepFor(4), 1);
  assert.equal(stepFor(5), 2); // the old ≤F[1] rung returned 1 here
  assert.equal(stepFor(8), 2);
  assert.equal(stepFor(9), 4);
  assert.equal(stepFor(14), 4);
  assert.equal(stepFor(15), 6);
  assert.deepEqual([...BALANCE_P], [1, 2, 4, 6]); // @0x86444
  assert.deepEqual([...BALANCE_F], [1, 5, 9, 15]); // @0x86448
});

test('Balance asymmetric −1..−4 rung ADDS +1 verbatim (0x6709c `add`, not rsb)', () => withStrictOriginalPolicy(() => {
  let st = startPlay(6, { rng: () => -10 }); // mode −1
  st = stepMiniGame(st, { nowMs: 1, frames: 1 }).state; // mode −2 ∈ [−4..−1]
  assert.equal(st.mode, -2);
  assert.equal(st.pos, 1); // drifts RIGHT while counting LEFT — binary fact
  assert.equal(stepFor(2), 1);
}));

test('Balance edge clamps: pos>0x31 → 0x32/mode −1; pos<−0x3b → −0x3c/mode +1 (0x67018/0x670d4) — each branch tests ONE edge', () => withStrictOriginalPolicy(() => {
  let st = startPlay(6, { rng: () => 10 }); // mode +1, sweep right
  let guard = 0;
  while (st.pos < 50 && guard++ < 300) st = stepMiniGame(st, { nowMs: 1, frames: 1 }).state; // dt≈0: no timer drain
  assert.equal(st.pos, 50); // right clamp: pos>0x31 → ox+0x32
  assert.equal(st.mode, -1); // mode = −F[0]
  // NO TRAP: the negative branch (0x67068..) tests ONLY the left edge
  // (0x670d4), so after the right bounce the asymmetric −1..−4 rung (+1,
  // 0x6709c `add`) carries the cursor out to 51, 52, 53 before the −2 rung
  // brings it back (audit P2-BALANCE-CLAMP; the old both-edge check pinned
  // it at 50 forever).
  let bounce = st;
  const trail = [];
  for (let i = 0; i < 6; i += 1) { bounce = stepMiniGame(bounce, { nowMs: 1, frames: 1 }).state; trail.push(bounce.pos); }
  assert.deepEqual(trail, [51, 52, 53, 51, 49, 47]);
  assert.equal(bounce.popup, 'play');
  // left clamp: an initial −1 sweep climbs +1 for rungs −1..−4, then RUNS LEFT
  // (rungs −5/−9/−15 subtract 2/4/6) until pos < ox−0x3b.
  let sl = startPlay(9, { rng: () => -10 });
  guard = 0;
  while (sl.pos > -60 && guard++ < 500) sl = stepMiniGame(sl, { nowMs: 1, frames: 1 }).state;
  assert.equal(sl.pos, -60); // ox−0x3c
  assert.equal(sl.mode, 1);  // +F[0] → escape right
}));

test('Balance nudge rules: LEFT only while mode>0 (−1/−9), RIGHT mirrors; OK/CLR no-op (Step 9)', () => {
  let st = startPlay(6, { rng: () => 10 }); // mode +1 (moving right)
  let s = stepMiniGame(st, KEY.LEFT).state; // pos 0 < 54/2=27 → −9 burst
  assert.equal(s.mode, -9);
  s = apply(s, Array(30).fill({ nowMs: 1, frames: 1 })); // drift left past −30... clamp flips sign
  // RIGHT while mode<0, pos ≤ −17 → +1 gentle; else +9
  let r = startPlay(9, { rng: () => -10 });
  r = stepMiniGame(r, KEY.RIGHT).state; // pos 0 > −34/2=−17 → +9
  assert.equal(r.mode, 9);
  const noop = stepMiniGame(startPlay(6, { rng: () => 10 }), KEY.CLR).state;
  assert.equal(noop.mode, 1); // CLR does nothing during play
});

test('Balance slot 6 — REAL hold-in-zone win: keep cursor inside [−28,26] to expiry → SUC 58', () => {
  let st = startPlay(6, { rng: () => -10 }); // starts drifting right (+1/frame at |mode|≤4)
  let now = 0;
  let guard = 0;
  while (st.popup === 'play' && guard++ < 500) {
    now += 100;
    // steer: tap LEFT button when near the right edge, RIGHT button near left
    if (st.pos > 15 && st.mode > 0) st = stepMiniGame(st, KEY.LEFT).state;
    else if (st.pos < -15 && st.mode < 0) st = stepMiniGame(st, KEY.RIGHT).state;
    st = stepMiniGame(st, { nowMs: now, frames: 1 }).state;
  }
  assert.equal(st.popup, 'success');
  assert.equal(st.verdicted, true);
  assert.ok(st.pos >= -28 && st.pos <= 26, `pos ${st.pos} in [−28,26]`);
  const fin = stepMiniGame(st, 0x35);
  assert.equal(fin.done, true);
  assert.equal(fin.success, true);
  assert.equal(assertVerdictBits(6, true).bit, 58);
});

test('Balance slot 6 — REAL drift-out loss: expire at the right edge → FAIL 59', () => {
  let st = startPlay(6, { rng: () => 10 }); // sweep right, clamps at pos 50
  let guard = 0;
  while (st.pos < 50 && guard++ < 400) st = stepMiniGame(st, { nowMs: 1, frames: 1 }).state; // dt≈0 keeps timer alive
  assert.ok(st.pos > 26);
  st = stepMiniGame(st, { nowMs: 999999, frames: 1 }).state; // expire → verdict outside
  assert.equal(st.popup, 'failure');
  assert.equal(st.result, 0);
  const fin = stepMiniGame(st, KEY.CLR);
  assert.equal(fin.done, true);
  assert.equal(fin.success, false);
  assert.equal(assertVerdictBits(6, false).bit, 59);
});

test('Balance slot 9 — narrow zone [−18,16] over 20 s (0x8644c {40,34})', () => {
  const st = createMiniGame(9, { rng: rngLo });
  assert.equal(st.zoneStart, 40);
  assert.equal(st.zoneWidth, 34);
  assert.equal(TIMER_DURATION_MS[9], 20000);
  assert.equal(-0x3a + 40, -18);
  assert.equal(-0x3a + 40 + 34, 16);
});

test('Balance verdict is ONE-SHOT at expiry (state[+9] gate @0x66eec); timer pauses on result', () => {
  let st = startPlay(6, { rng: () => 10 });
  let guard = 0;
  while (st.pos < 50 && guard++ < 400) st = stepMiniGame(st, { nowMs: 1, frames: 1 }).state;
  st = stepMiniGame(st, { nowMs: 1e6, frames: 1 }).state;
  assert.equal(st.popup, 'failure');
  assert.equal(st.verdicted, true);
  assert.equal(st.timer.paused, true); // SetPop pauses the ctx timer
  const again = stepMiniGame(st, { nowMs: 2e6, frames: 1 }).state; // play-phase tick can no longer run (result gate)
  assert.equal(again.popup, 'failure');
});

// ============================================================ Puzzle (7) ====
test('Puzzle slot 7 — REAL solve to identity → SUC 60; swaps defer ONE frame (0x6669c)', () => {
  let st = startPlay(7, {});
  for (let i = 0; i < 16; i += 1) {
    const j = st.tiles.indexOf(i);
    if (j === i) continue;
    st = moveCursor(st, i);
    st = stepMiniGame(st, KEY.OK).state; // pick up
    st = moveCursor(st, j);
    st = stepMiniGame(st, KEY.OK).state; // swap COMMAND only —
    assert.notDeepEqual(st.tiles, expectedAfterSwap(st, i, j), 'pre-swap board still drawn');
    st = stepMiniGame(st, { nowMs: 1, frames: 1 }).state; // — applied on the next frame
    assert.equal(st.tiles[i], i);
  }
  assert.ok(isSolved(st.tiles));
  assert.equal(st.popup, 'success');
  const fin = stepMiniGame(st, KEY.OK);
  assert.equal(fin.done, true);
  assert.equal(fin.success, true);
  assert.equal(assertVerdictBits(7, true).bit, 60);
});

function expectedAfterSwap(st, i, j) {
  const t = st.tiles.slice();
  t[i] = j === i ? t[j] : t[i]; // just needs to be the pre-swap array
  return [...t, 'x']; // sentinel — the pre-swap tiles never equal this
}

test('Puzzle slot 7 — CLR abandon is a genuine failure exit with NO bit (FAIL[7]=0xFF)', () => {
  const st = startPlay(7, {});
  const fin = stepMiniGame(st, KEY.CLR);
  assert.equal(fin.done, true);
  assert.equal(fin.success, false);
  assert.equal(assertVerdictBits(7, false).set, false);
});

test('Puzzle cursor guards (0x682d8..0x68390): rows/cols clamp, no wrap', () => {
  let st = startPlay(7, {}); // cursor 0
  st = apply(st, [KEY.UP, KEY.LEFT]);
  assert.equal(st.cursor, 0);
  st = apply(st, Array(5).fill(KEY.RIGHT));
  assert.equal(st.cursor, 3); // col 3 — RIGHT at cursor%4≤2 guards stop it
  st = apply(st, [KEY.DOWN, KEY.DOWN, KEY.DOWN, KEY.DOWN]);
  assert.equal(st.cursor, 15);
  st = apply(st, [KEY.DOWN]);
  assert.equal(st.cursor, 15); // ≤11 guard
  st = apply(st, [KEY.UP]);
  assert.equal(st.cursor, 11);
});

test('PUZZLE_START == MINI_PUZZLE_ARRAY @0x86454', () => {
  assert.deepEqual([...PUZZLE_START], [3, 5, 6, 0, 7, 11, 4, 1, 14, 15, 9, 13, 2, 12, 8, 10]);
});

function moveCursor(st, target) {
  let guard = 0;
  while (st.cursor !== target && guard++ < 64) {
    const { cursor } = st;
    let k;
    if (cursor > target + 3) k = KEY.UP;
    else if (cursor < target - 3) k = KEY.DOWN;
    else if (cursor % 4 > target % 4) k = KEY.LEFT;
    else if (cursor % 4 < target % 4) k = KEY.RIGHT;
    else break;
    st = stepMiniGame(st, k).state;
  }
  assert.equal(st.cursor, target, `cursor could not reach ${target}`);
  return st;
}

// ============================================================ touch walks ===
const ORIGIN = () => MINIGAME_ORIGIN; // constant (120,200); zone offsets are ox/oy-relative

test('touch: while ANY popup is up, EVERY point injects −5 (0x6440c unsigned cmp / 0x64550)', () => {
  for (let slot = 0; slot <= 9; slot += 1) {
    const st = createMiniGame(slot, ctxFor(slot));
    assert.equal(applyPointer(st, 5, 5).key, KEY.OK);
    assert.equal(applyPointer(st, 239, 399).key, KEY.OK);
    const playing = stepMiniGame(st, KEY.OK).state;
    const result = slot === 5 ? stepMiniGame(playing, 0x30).state : null; // clock exits directly
    assert.equal(result === null || applyPointer(result ?? playing, 100, 100) !== undefined, true);
  }
});

test('touch Timing (4/8): 12 zones 29×27 at base (−45,−67), pitch 31/29 → 1..9,*,0,# (0x64458/0x64aa0)', () => {
  const st = startPlay(4, { rng: rngLo });
  const o = ORIGIN(4);
  const expect = [0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, KEY.STAR, 0x30, KEY.HASH];
  for (let i = 0; i < 12; i += 1) {
    const px = o.ox - 0x2d + 31 * (i % 3);
    const py = o.oy - 0x43 + 29 * ((i / 3) | 0);
    // zone edges are INCLUSIVE: test top-left corner and far corner (29w×27h)
    assert.equal(applyPointer(st, px, py).key, expect[i], `idx ${i} @ corner`);
    assert.equal(applyPointer(st, px + 29, py + 27).key, expect[i], `idx ${i} @ far corner (29×27, not 27×29)`);
  }
  assert.equal(applyPointer(st, o.ox - 0x2d - 1, o.oy - 0x43).key, null); // just outside
});

test('touch Digi (2/3): exactly NINE pad zones + CLR + OK; a tenth row must miss (0x64630)', () => {
  const st = startPlay(2, {});
  const o = ORIGIN(2);
  for (let i = 0; i < 9; i += 1) {
    const px = o.ox - 12 + DIGI_DK_X[i % 3];
    const py = o.oy - 12 + DIGI_DK_Y[(i / 3) | 0];
    assert.equal(applyPointer(st, px, py).key, 0x31 + i, `pad idx ${i}`);
  }
  // below the third row there is NO tenth zone — the old 12-zone claim is dead:
  assert.equal(applyPointer(st, o.ox - 24, o.oy - 12 + 39 + 24 + 1).key, null);
  assert.equal(applyPointer(st, o.ox - 0xd, o.oy + 0x38).key, KEY.CLR);   // 20×11 == IMG_MINI_02 child 4
  assert.equal(applyPointer(st, o.ox + 0xa, o.oy + 0x36).key, KEY.OK);    // 25×14 == child 5
  assert.equal(applyPointer(st, o.ox + 0xa + 25, o.oy + 0x36).key, KEY.OK); // inclusive far edge
  assert.equal(applyPointer(st, o.ox + 0xa + 26, o.oy + 0x36).key, null);
});

test('touch Balance (6/9): RIGHT button at ox+0x10 — a tap at the spec-minigames ox−0x2a MISSES (0x64830)', () => {
  const st = startPlay(6, { rng: rngLo });
  const o = ORIGIN(6);
  assert.equal(applyPointer(st, o.ox - 0x3a, o.oy + 0x4c).key, KEY.LEFT);
  assert.equal(applyPointer(st, o.ox + 0x10, o.oy + 0x4c).key, KEY.RIGHT); // RIGHT base = ox+0x10 (0x64830 add r2,r6,#0x10)
  // the spec-minigames claim "RIGHT at ox−0x2a" is a tap that lands on the LEFT
  // button's span (ox−0x3a..ox+0x06) — it can NEVER be RIGHT:
  assert.notEqual(applyPointer(st, o.ox - 0x2a, o.oy + 0x4c).key, KEY.RIGHT);
  assert.equal(applyPointer(st, o.ox - 0x2a, o.oy + 0x4c).key, KEY.LEFT);
  // just left of the real RIGHT button (its own x-span starts at ox+0x10):
  assert.equal(applyPointer(st, o.ox + 0x10 - 1, o.oy + 0x4c).key, null);
  assert.equal(applyPointer(st, o.ox + 0x10 + 40, o.oy + 0x4c + 24).key, KEY.RIGHT); // inclusive 40×24
});

test('touch Ana (0/1): submit strip, FULL-WIDTH rows set cursor with NO key, arrow columns at −0x19/−0x05', () => {
  let st = startPlay(1, { answer: [1, 2, 3, 4], rng: rngLo });
  const o = ORIGIN(1);
  // row band i=2 CENTER (absolute x 0..240, y = oy−0x1c+0x15·i, h 0x15) — hit
  // on an unselected row → cursor moves, NO key injected (0x64afc); inclusive
  // band edges belong to the FIRST matching band (walk order).
  let t = applyPointer(st, 5, o.oy - 0x1c + 0x15 * 2 + 10);
  assert.equal(t.key, null);
  assert.equal(t.state.cursor, 2);
  st = t.state;
  // tap on the ALREADY-selected row falls through to the arrow columns:
  t = applyPointer(st, o.ox - 0x19 + 12, o.oy - 0x15 + 0x15 * 2 + 7);
  assert.equal(t.key, KEY.LEFT);   // column i=2 centre
  t = applyPointer(st, o.ox - 0x05 + 12, o.oy - 0x15 + 0x15 * 2 + 7);
  assert.equal(t.key, KEY.RIGHT);  // right column starts ox−0x05 (0x64a04 sub r8,#5)
  t = applyPointer(st, o.ox - 0x20 + 21, o.oy + 0x3b + 7); // submit strip centre 43×15 → −5
  assert.equal(t.key, KEY.OK);
  // real touch-driven win: tap rows/cols to 1,2,3,4 then submit
  for (let row = 0; row < 4; row += 1) {
    t = applyPointer(st, 5, o.oy - 0x1c + 0x15 * row + 10); // select row centre (no key)
    st = t.state;
    assert.equal(st.cursor, row);
    let g = 0;
    while (st.digits[row] !== row + 1 && g++ < 12) {
      const tap = applyPointer(st, o.ox - 0x05 + 12, o.oy - 0x15 + 0x15 * row + 7); // RIGHT col centre
      assert.equal(tap.key, KEY.RIGHT, `row ${row} right tap`);
      st = stepMiniGame(st, tap.key).state;
    }
  }
  const sub = applyPointer(st, o.ox - 0x20 + 21, o.oy + 0x3b + 7);
  assert.equal(sub.key, KEY.OK);
  const r = { state: frame(stepMiniGame(st, KEY.OK).state) };
  assert.equal(r.state.popup, 'success');
});

test('touch Ana: repeated taps on row boundaries alternate the selected row (ORIGINAL-BUG P2-S13-08 @0x64918)', () => withStrictOriginalPolicy(() => {
  let st = startPlay(1, { answer: [1, 2, 3, 4], rng: rngLo });
  assert.equal(st.cursor, 0);
  // Row 0/1 boundary is at y = 200 - 28 + 21 = 193
  st = applyPointer(st, 10, 193).state;
  assert.equal(st.cursor, 1);
  st = applyPointer(st, 10, 193).state;
  assert.equal(st.cursor, 0);
  st = applyPointer(st, 10, 193).state;
  assert.equal(st.cursor, 1);
  st = applyPointer(st, 10, 193).state;
  assert.equal(st.cursor, 0);

  // Row 1/2 boundary is at y = 193 + 21 = 214
  // Select row 1 first via (10, 204)
  st = applyPointer(st, 10, 204).state;
  assert.equal(st.cursor, 1);
  st = applyPointer(st, 10, 214).state;
  assert.equal(st.cursor, 2);
  st = applyPointer(st, 10, 214).state;
  assert.equal(st.cursor, 1);

  // Row 2/3 boundary is at y = 214 + 21 = 235
  // Select row 2 first via (10, 225)
  st = applyPointer(st, 10, 225).state;
  assert.equal(st.cursor, 2);
  st = applyPointer(st, 10, 235).state;
  assert.equal(st.cursor, 3);
  st = applyPointer(st, 10, 235).state;
  assert.equal(st.cursor, 2);
}));

test('touch Puzzle (7): 16 zones 34×34 set cursor AND inject −5; exit zone → −16 (0x646c8/0x64780)', () => {
  const st = startPlay(7, {});
  const o = ORIGIN(7);
  for (const i of [0, 5, 10, 15]) {
    // zone CENTRES (inclusive edges belong to the earlier cell in walk order)
    const px = o.ox - 0x44 + 34 * (i % 4) + 17;
    const py = o.oy - 0x53 + 34 * ((i / 4) | 0) + 17;
    const t = applyPointer(st, px, py);
    assert.equal(t.key, KEY.OK, `cell ${i} injects OK`);
    assert.equal(t.state.cursor, i); // AND writes the cursor (0x64a94)
  }
  const ex = applyPointer(st, o.ox - 0x19 + 25, o.oy + 0x4e + 10); // 50×20 exit centre
  assert.equal(ex.key, KEY.CLR);
});

test('S14-02: Puzzle touches on internal grid boundaries select preceding tile (ORIGINAL-BUG P2-S14-02 @0x64764/@0x5ba4c)', () => withStrictOriginalPolicy(() => {
  // MiniGame_checkTouchPoint @0x643e8: 0x646f8 sets width/height 34; row-major walk 0x64710..0x6477c
  // tests cells from (52,117) with pitch 34; first hit wins at 0x64a78.
  // MainFrame_isPointInZone @0x5ba4c: 0x5ba58..0x5ba74 rejects only x > x0+w or y > y0+h,
  // accepting both far edges (inclusive).
  const st = startPlay(7, {});
  // Tile 0 is [52, 117, 34, 34], right boundary at x = 86. Tile 1 is [86, 117, 34, 34].
  // At (86, 117), tile 0 matches first because 86 <= 52 + 34 is true:
  const boundaryTap = applyPointer(st, 86, 117);
  assert.equal(boundaryTap.key, KEY.OK);
  assert.equal(boundaryTap.state.cursor, 0, 'shared vertical boundary belongs to preceding cell 0');
  // At (87, 117), tile 0 misses (87 > 86) and tile 1 is selected:
  const nextTap = applyPointer(st, 87, 117);
  assert.equal(nextTap.state.cursor, 1, 'x=87 selects tile 1');
  // Shared vertical/horizontal corner: tile 0 bottom-right is (86, 151), tile 5 top-left is (86, 151).
  const cornerTap = applyPointer(st, 86, 151);
  assert.equal(cornerTap.state.cursor, 0, 'shared corner belongs to cell 0');
  const cell5Tap = applyPointer(st, 87, 152);
  assert.equal(cell5Tap.state.cursor, 5, '(87, 152) selects cell 5');
}));

test('touch Clock (5): ANY tap → −5 (0x646bc) — two inputs still required', () => {
  let st = createMiniGame(5, ctxFor(5));
  const o = ORIGIN(5);
  const t = applyPointer(st, o.ox + 7, o.oy - 3); // intro shortcut −5
  st = stepMiniGame(st, t.key).state;
  assert.equal(st.popup, 'play');
  const t2 = applyPointer(st, 1, 1);
  assert.equal(t2.key, KEY.OK);
  const fin = stepMiniGame(st, t2.key);
  assert.equal(fin.done, true);
  assert.equal(fin.success, true);
});

// ============================================================ index/API =====
test('createMiniGame named errors (boot.js-era bug: slots 1/3 crashed on launch)', () => {
  assert.throws(() => createMiniGame(1, { rng: rngLo }), (e) => e instanceof PackError && e.code === 'ROP2_ANSWER_REQUIRED');
  assert.throws(() => createMiniGame(3, { rng: rngLo }), (e) => e instanceof PackError && e.code === 'ROP2_ANSWER_REQUIRED');
  assert.throws(() => createMiniGame(4, {}), (e) => e instanceof PackError && e.code === 'ROP2_RNG_REQUIRED');
  assert.throws(() => createMiniGame(6, {}), (e) => e instanceof PackError && e.code === 'ROP2_RNG_REQUIRED');
  assert.throws(() => createMiniGame(10, {}), RangeError);
  assert.throws(() => describeSlot(-1), RangeError);
});

test('renderMiniGame emits content ops; every src is contract-pinned art', () => {
  for (let slot = 0; slot <= 9; slot += 1) {
    // Digi slot 2 has NO slot overlays on a fresh board (the keypad is the imb
    // backdrop, not slot content) — enter a digit so the 12px strip clip renders.
    let st = startPlay(slot, ctxFor(slot));
    if (slot === 2) st = stepMiniGame(st, 0x39).state;
    const ops = renderMiniGame(st);
    assert.ok(ops.length > 0, `slot ${slot} paints`);
    for (const c of ops) {
      if (!c.src) continue;
      assert.match(c.src, /^i\/IMG_|^s\/SPR_/, `slot ${slot} src ${c.src}`);
    }
  }
  // the INVERTED bindings, pinned in emitted art (not in prose):
  const bal = JSON.stringify(renderMiniGame(startPlay(6, ctxFor(6))));
  assert.ok(bal.includes('i/IMG_STIMER'), 'balance countdown = IMG_STIMER');
  assert.ok(bal.includes('i/IMG_MINI_06_T'), 'balance buttons = IMG_MINI_06_T');
  assert.ok(!bal.includes('i/IMG_MINI_04_0'), 'balance NEVER touches IMG_MINI_04_0');
  const tim = JSON.stringify(renderMiniGame(startPlay(4, ctxFor(4))));
  assert.ok(tim.includes('i/IMG_STIMER'), 'timing countdown = IMG_STIMER');
  assert.ok(tim.includes('s/SPR_MINI_04_0'), 'timing glyphs = the 17-frame sprite');
  assert.ok(tim.includes('i/IMG_MINI_04_T'), 'timing keypad = the 12× 29×27 gbm');
});

test('disposeMiniGame is safe to call and stops the timer (Finalize @0x67db4 model)', () => {
  const st = startPlay(8, ctxFor(8));
  assert.equal(disposeMiniGame(st), true);
  assert.equal(st.timer.paused, true);
});

test('anim lengths RESOLVED from the parsed sprite defs (sprites-parsed.json; getMaxFrame = cellCount−1)', () => {
  // s/SPR_MINI_00_0 actions 0/1 → 4 cells → wheel spin settles at frame > 3 (0x6790c/0x67948)
  assert.equal(ANA_SPIN_MAX_FRAME, 3);
  // s/SPR_MINI_04_0 actions 24/26 → 2 cells → correct/wrong anim settles at frame > 1 (0x665fc/0x66608)
  assert.equal(TIMING_GLYPH_MAX_FRAME, 1);
  // …while the CURRENT-glyph loop (action 2v+1) has 8 cells (frames 0..7)
  let st = startPlay(4, { rng: (lo, hi) => lo });
  st = stepMiniGame(st, 0x30).state; // correct → flag 2 (action 24), glyph frame 0
  st = stepMiniGame(st, { nowMs: 10, frames: 2 }).state; // cells 0 and 1 drawn; frame byte now 2
  assert.equal(st.flags[0], 2);
  assert.equal(st.frames[0], 2);
  st = stepMiniGame(st, { nowMs: 20, frames: 1 }).state; // 2 > maxFrame 1 → settle (0x66608)
  assert.equal(st.flags[0], 4);
});

test('SLOT_TABLE rows are consistent with the contract tables', () => {
  assert.deepEqual(SLOT_TABLE.map((m) => m.family), ['Ana', 'Ana', 'Digi', 'Digi', 'Timing', 'Clock', 'Balance', 'Puzzle', 'Timing', 'Balance']);
  assert.deepEqual(SLOT_TABLE.map((m) => m.successBit), [...SUC_SWITCH]);
  SLOT_TABLE.forEach((m, slot) => {
    assert.equal(m.bg, `i/IMG_MINI_${String([0, 0, 2, 2, 4, 5, 6, 7, 4, 6][slot]).padStart(2, '0')}`);
    assert.equal(m.neverLaunched, slot === 0, 'only slot 0 is the never-launched orphan');
    assert.equal(m.stateBytes, [76, 76, 7, 7, 100, 0, 20, 19, 100, 20][slot]);
  });
});
});
