import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { loadRoP2Scenario, decodeRoP2FunctionBytes } from '../src/game/rop2/scenario.js';
import { createRoP2GameOverAdapter } from '../src/ui/rop2/host/gameover.js';
import { createRoP2CreditsAdapter } from '../src/ui/rop2/host/credits.js';
import { createRoP2KeyLatch } from '../src/ui/rop2/keylatch.js';
import { rop2NativeKeyForBrowserKey, rop2KeyIntent } from '../src/ui/rop2/keys.js';
import { encodeRunSave, decodeRunSave } from '../src/game/rop2/saves.js';
import { APP_SRC, buildHostHarness } from './helpers/rop2-host-test-harness.js';

// [S01-06] Native EventMgr_Render @0x3fb08 executes tickEvent @0x3fb5c (running op26/op15)
// and immediately tests staffBusy @0x3fb84-0x3fb8c / tail-calls drawStaff @0x3fcd8 or
// branches @0x3fb80 to drawGameOver @0x3fce4 on the exact same event frame.
// EventMgr_drawStaff @0x3b874 advances progress 1 / Y 397 on that first frame.
// GameFrame_loadGameOver @0x43c98 + drawGameOver advances its frame counter to 1 immediately.
// GameFrame_PlaytimePause @0x42f98 is idempotent on repeated resume (cmp r3, r6 @0x42fb0; beq @0x42fd0),
// charging elapsed wall clock time once per outer frame (50ms per frame).

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

test('S01-06: app.js mounts gameover and credits immediately after session tick', () => {
  const sliceStart = appSrc.indexOf('function rop2GameSlice(');
  assert.ok(sliceStart >= 0, 'rop2GameSlice exists in src/app.js');
  const sliceEnd = appSrc.indexOf('function syncRoP2SurfaceTransitions()', sliceStart);
  assert.ok(sliceEnd > sliceStart, 'syncRoP2SurfaceTransitions follows rop2GameSlice');
  const sliceBody = appSrc.slice(sliceStart, sliceEnd);

  // Assert that after session.tick(), animSnap checks mount gameover and credits
  assert.match(
    sliceBody,
    /if \(animSnap\.wait === 'gameover'\) \{\s*ensureRoP2GameOverMount\(\);\s*\} else if \(animSnap\.wait === 'credits'\) \{\s*ensureRoP2CreditsMount\(\);\s*\}/,
    'newly created gameover and credits owners must be mounted immediately after the VM tick'
  );
});

test('S01-06: native EventMgr_Render dispatches drawStaff and drawGameOver on the op frame; PlaytimePause idempotent', () => {
  const binPath = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  if (fs.existsSync(binPath)) {
    const buf = fs.readFileSync(binPath);
    // 0x3fb5c: bl EventMgr_tickEvent
    assert.equal(buf.readUInt32LE(0x3fb5c) >>> 24, 0xeb, 'bl tickEvent');
    // 0x3fb80: bne drawGameOver branch target
    assert.equal(buf.readUInt32LE(0x3fb80) >>> 28, 0x1, 'bne drawGameOver');
    // 0x3fb8c: bne drawStaff branch target
    assert.equal(buf.readUInt32LE(0x3fb8c) >>> 28, 0x1, 'bne drawStaff');
    // 0x42fb0: cmp r3, r6 in GameFrame_PlaytimePause (idempotence check)
    assert.equal(buf.readUInt32LE(0x42fb0), 0xe1530006, 'cmp r3, r6 @0x42fb0');
    // 0x42fb8: beq 0x42fd0 in GameFrame_PlaytimePause
    assert.equal(buf.readUInt32LE(0x42fb8), 0x0a000004, 'beq 0x42fd0 @0x42fb8');
  }
});

function createSession(instructions) {
  const maps = [
    {
      id: 0,
      imageId: 0,
      functions: {
        count: 1,
        chunks: [{ id: 0, instructions }],
      },
      conditions: { count: 1, chunks: [{ id: 0, hex: '' }] },
      sprites: [],
    },
  ];
  const dims = new Map([[0, { w: 275, h: 206 }]]);
  return new RoP2GameSession({ maps, sprites: [], imageDimensions: dims, gamePack: ROP2_PACK, clearCount: 0 });
}

test('S01-06: immediate gameover mount starts animation at frame 1 and charges play time once (50ms, not 100ms)', () => {
  // op10 delay 1 -> op15 gameover (ending 11)
  const instructions = [
    { opcode: 10, operands: Uint8Array.from([1]), offset: 0 },
    { opcode: 15, operands: Uint8Array.from([11]), offset: 2 },
  ];
  const session = createSession(instructions);
  session.loadMap(0);
  session.funcQueue = [{ id: 0, pc: 0, instructions }];
  session.pump();
  assert.equal(session.wait, 'delay');

  session.game.playTimeMs = 450;

  let sessionTickedThisSlice = false;
  const ctx = {
    session: {
      gameoverId: () => (session.wait === 'gameover' ? session.pendingRequest?.id ?? 11 : null),
      gameoverPlayFrame: (ms) => session.accruePlayTime(ms),
      gameoverChapterFrame: (ms) => session.accrueChapterTime(ms),
    },
  };
  const adapter = createRoP2GameOverAdapter(ctx);

  // --- Frame 1 (50ms slice): delay expires, op15 runs inside session.tick ---
  sessionTickedThisSlice = true;
  session.tick(50);
  assert.equal(session.wait, 'gameover');
  // session.tick charged 50ms: 450 -> 500
  assert.equal(session.game.playTimeMs, 500, 'session.tick charged 50ms for this slice');

  // Immediate mount in rop2GameSlice with skipInitialClockCharge
  adapter.mount({ endingId: 11, skipInitialClockCharge: sessionTickedThisSlice });
  assert.equal(adapter.status().mounted, true);

  // Adapter tick at end of rop2GameSlice
  adapter.tick(50);
  // Animation advanced immediately on the op15 frame
  assert.equal(adapter.status().frame, 1, 'gameover animation advanced to frame 1 on op15 frame');
  // Play time was NOT charged twice on this frame
  assert.equal(session.game.playTimeMs, 500, 'play time remains 500ms (charged once across the frame)');

  // --- Frame 2 (subsequent 50ms slice): wait is gameover, session does not tick ---
  sessionTickedThisSlice = false;
  adapter.tick(50);
  assert.equal(adapter.status().frame, 2, 'gameover animation advanced to frame 2 on next frame');
  assert.equal(session.game.playTimeMs, 550, 'play time accrued 50ms on second frame (total 550ms)');
});

test('S01-06: immediate credits mount starts animation at y 397 / progress 1 and charges play time once (50ms, not 100ms)', () => {
  // op10 delay 1 -> op26 staff roll
  const instructions = [
    { opcode: 10, operands: Uint8Array.from([1]), offset: 0 },
    { opcode: 26, operands: Uint8Array.from([]), offset: 2 },
  ];
  const session = createSession(instructions);
  session.loadMap(0);
  session.funcQueue = [{ id: 0, pc: 0, instructions }];
  session.pump();
  assert.equal(session.wait, 'delay');

  session.game.playTimeMs = 1450;

  let sessionTickedThisSlice = false;
  const ctx = {
    session: {
      creditsPlayFrame: (ms) => session.accruePlayTime(ms),
      creditsChapterFrame: (ms) => session.accrueChapterTime(ms),
    },
    content: () => ({}),
  };
  const adapter = createRoP2CreditsAdapter(ctx);

  // --- Frame 1 (50ms slice): delay expires, op26 runs inside session.tick ---
  sessionTickedThisSlice = true;
  session.tick(50);
  assert.equal(session.wait, 'credits');
  // session.tick charged 50ms: 1450 -> 1500
  assert.equal(session.game.playTimeMs, 1500, 'session.tick charged 50ms for this slice');

  // Immediate mount in rop2GameSlice with skipInitialClockCharge
  adapter.mount({ text: 'Credits\nRoll', skipInitialClockCharge: sessionTickedThisSlice, lineCount: 10 });
  assert.equal(adapter.status().mounted, true);

  // Adapter tick at end of rop2GameSlice
  adapter.tick(50);
  // Animation advanced immediately on the op26 frame: progress 1, scrollY 397
  assert.equal(adapter.status().frame, 1, 'credits animation advanced to progress 1 on op26 frame');
  assert.equal(adapter.status().scrollY, 397, 'credits roll scrollY position is 397 on frame 1');
  assert.equal(adapter.status().progress, 1, 'credits progress is 1 on frame 1');
  // Play time was NOT charged twice on this frame
  assert.equal(session.game.playTimeMs, 1500, 'play time remains 1500ms (charged once across the frame)');

  // --- Frame 2 (subsequent 50ms slice): wait is credits, session does not tick ---
  sessionTickedThisSlice = false;
  adapter.tick(50);
  assert.equal(adapter.status().frame, 2, 'credits animation advanced to progress 2 on next frame');
  assert.equal(adapter.status().scrollY, 394, 'credits roll scrollY position is 394 on frame 2');
  assert.equal(adapter.status().progress, 2, 'credits progress is 2 on frame 2');
  assert.equal(session.game.playTimeMs, 1550, 'play time accrued 50ms on second frame (total 1550ms)');
});

test('S01-06: selectable frame rates (142, 100, 76, 62, 52, 50ms) charge exactly one elapsed span per slice on real rop2GameSlice', () => {
  const mapsPath = fs.existsSync(path.join(ROOT, 'public', 'assets2', 'maps.json'))
    ? path.join(ROOT, 'public', 'assets2', 'maps.json')
    : path.join(ROOT, '.analysis', 'rop2', 'assets', 'maps.json');
  const mapsJson = JSON.parse(fs.readFileSync(mapsPath, 'utf8'));
  const contentPath = fs.existsSync(path.join(ROOT, 'public', 'assets2', 'content.json'))
    ? path.join(ROOT, 'public', 'assets2', 'content.json')
    : path.join(ROOT, '.analysis', 'rop2', 'assets', 'content.json');
  const contentJson = JSON.parse(fs.readFileSync(contentPath, 'utf8'));
  const scenario = loadRoP2Scenario(mapsJson);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  const imgDims = new Map(Array.from({ length: 150 }, (_, i) => [i, { w: 275, h: 206 }]));

  function setupGameOverHost(periodMs, initialPlayTimeMs, customSrc = APP_SRC, hooks = {}) {
    const session = new RoP2GameSession({
      maps: vmMaps, sprites: [], imageDimensions: imgDims, gamePack: ROP2_PACK, clearCount: 0,
    });
    session.loadMap(5);
    const sc5 = scenario.byScene.get(5);
    const f3Chunk = sc5.functions.chunks.find((c) => c.id === 3);
    const f3Ins = decodeRoP2FunctionBytes(Uint8Array.from(Buffer.from(f3Chunk.hex, 'hex')));

    session.wait = null;
    session.funcQueue = [{ id: 3, pc: 44, instructions: f3Ins }];
    session.game.playTimeMs = initialPlayTimeMs;

    const canvas = { dataset: {} };
    const rop2KeyLatch = createRoP2KeyLatch();
    const rop2 = { session, advanceRoomTick: () => false };
    const rop2Host = {
      title: { tick() {} },
      select: { tick() {} },
      acquisition: { tick() {} },
      gameover: null,
      credits: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
      audio: { noteGesture() {}, handle() {} },
    };
    const rop2Hud = { eventZones: {} };
    const factory = buildHostHarness(customSrc);
    const host = factory(
      rop2, canvas, rop2KeyLatch, rop2Host, rop2Hud,
      { isOpen: () => false }, { open: false }, 0, () => false, { isCurrent: () => true }, 1,
      rop2NativeKeyForBrowserKey, rop2KeyIntent
    );
    rop2Host.gameover = createRoP2GameOverAdapter({
      session: {
        ...host.rop2Session,
        gameoverFlushEndings: () => {
          hooks.onFlush?.(session.game.playTimeMs, session.game);
        },
        gameoverResolve: () => {
          hooks.onResolve?.();
        },
        gameoverFinish: (endingId, dest) => {
          hooks.onFinish?.(endingId, dest);
        },
      },
      content: () => contentJson,
      ctx: { fillRect: () => {} },
      assets: () => ({}),
      gameplayCadence: () => periodMs,
    });
    host.setSliceMs(periodMs);

    return { session, host, rop2Host, canvas };
  }

  function setupTrueEndingCreditsHost(periodMs, initialPlayTimeMs, customSrc = APP_SRC, hooks = {}) {
    const session = new RoP2GameSession({
      maps: vmMaps, sprites: [], imageDimensions: imgDims, gamePack: ROP2_PACK, clearCount: 0,
    });
    session.loadMap(124);

    // Play through shipped scene 124 without queue injection to reach op26
    while (!(session.funcQueue[0]?.id === 1 && session.funcQueue[0]?.pc === 17)) {
      if (session.wait === 'dialogue') session.requestDialogueAdvance(() => true);
      session.tick(50);
    }
    // Step 29 ticks of the 30-tick delay ahead of op26
    for (let i = 0; i < 29; i++) {
      session.tick(50);
    }
    assert.equal(session.wait, 'delay');
    assert.equal(session.funcQueue[0].pc, 17);

    // Set the initial playtime right before op26 executes
    session.game.playTimeMs = initialPlayTimeMs;

    const canvas = { dataset: {} };
    const rop2KeyLatch = createRoP2KeyLatch();
    const rop2 = { session, advanceRoomTick: () => false };
    const rop2Host = {
      title: { tick() {} },
      select: { tick() {} },
      acquisition: { tick() {} },
      gameover: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
      credits: null,
      audio: { noteGesture() {}, handle() {} },
    };
    const rop2Hud = { eventZones: {} };
    const factory = buildHostHarness(customSrc);
    const host = factory(
      rop2, canvas, rop2KeyLatch, rop2Host, rop2Hud,
      { isOpen: () => false }, { open: false }, 0, () => false, { isCurrent: () => true }, 1,
      rop2NativeKeyForBrowserKey, rop2KeyIntent
    );
    rop2Host.credits = createRoP2CreditsAdapter({
      session: {
        ...host.rop2Session,
        creditsFinished: () => {
          hooks.onFinished?.(session.game.playTimeMs);
          session.resolveCredits();
        },
      },
      content: () => contentJson,
      ctx: { fillRect: () => {} },
      assets: () => ({}),
      gameplayCadence: () => periodMs,
    });
    host.setSliceMs(periodMs);

    return { session, host, rop2Host, canvas };
  }

  // 1. Shipped Scene 5 Gameover across selectable periods: 142, 100, 76, 62, 52, 50 ms
  {
    const testCases = [
      { period: 142, init: 900, s1: 1042, s2: 1184 },
      { period: 100, init: 900, s1: 1000, s2: 1100 },
      { period: 76,  init: 900, s1: 976,  s2: 1052 },
      { period: 62,  init: 900, s1: 962,  s2: 1024 },
      { period: 52,  init: 900, s1: 952,  s2: 1004 },
      { period: 50,  init: 450, s1: 500,  s2: 550 },
    ];
    for (const tc of testCases) {
      const { session, host, rop2Host } = setupGameOverHost(tc.period, tc.init);
      // Slice 1: rop2GameSlice triggers op15, mounts gameover adapter, ticks adapter
      host.rop2GameSlice();
      assert.equal(session.wait, 'gameover');
      assert.equal(rop2Host.gameover.status().mounted, true);
      assert.equal(rop2Host.gameover.status().frame, 1, `gameover ${tc.period}ms frame == 1`);
      assert.equal(session.game.playTimeMs, tc.s1, `gameover ${tc.period}ms slice 1`);

      // Slice 2: terminal wait, rop2GameSlice runs without session tick, ticks adapter
      host.rop2GameSlice();
      assert.equal(rop2Host.gameover.status().frame, 2, `gameover ${tc.period}ms frame == 2`);
      assert.equal(session.game.playTimeMs, tc.s2, `gameover ${tc.period}ms slice 2`);
    }
  }

  // 2. Shipped Scene 124 True Ending Credits across selectable periods: 142, 100, 76, 62, 52, 50 ms
  {
    const testCases = [
      { period: 142, init: 2900, s1: 3042, s2: 3184 },
      { period: 100, init: 2900, s1: 3000, s2: 3100 },
      { period: 76,  init: 2900, s1: 2976, s2: 3052 },
      { period: 62,  init: 2900, s1: 2962, s2: 3024 },
      { period: 52,  init: 2900, s1: 2952, s2: 3004 },
      { period: 50,  init: 1450, s1: 1500, s2: 1550 },
    ];
    for (const tc of testCases) {
      const { session, host, rop2Host } = setupTrueEndingCreditsHost(tc.period, tc.init);
      // Slice 1: rop2GameSlice delay expires, op26 triggers, mounts credits adapter, ticks adapter
      host.rop2GameSlice();
      assert.equal(session.wait, 'credits');
      assert.equal(rop2Host.credits.status().mounted, true);
      assert.equal(rop2Host.credits.status().progress, 1, `credits ${tc.period}ms progress == 1`);
      assert.equal(session.game.playTimeMs, tc.s1, `credits ${tc.period}ms slice 1`);

      // Slice 2: terminal wait, rop2GameSlice runs without session tick, ticks adapter
      host.rop2GameSlice();
      assert.equal(rop2Host.credits.status().progress, 2, `credits ${tc.period}ms progress == 2`);
      assert.equal(session.game.playTimeMs, tc.s2, `credits ${tc.period}ms slice 2`);
    }
  }

  // 3. Complete True Ending Credits lifecycle with actual VFS roll text across all selectable rates
  //    (681 roll slices + 682nd post-freeStaff release/resume slice: init + 682 * period; S17-03)
  {
    for (const tc of [
      { period: 142, init: 2900, expectedFinal: 99744 },
      { period: 100, init: 2900, expectedFinal: 71100 },
      { period: 76,  init: 2900, expectedFinal: 54732 },
      { period: 62,  init: 2900, expectedFinal: 45184 },
      { period: 52,  init: 2900, expectedFinal: 38364 },
      { period: 50,  init: 2900, expectedFinal: 37000 },
    ]) {
      let creditsFinishedCalled = false;
      const { session, host, rop2Host } = setupTrueEndingCreditsHost(tc.period, tc.init, APP_SRC, {
        onFinished: () => { creditsFinishedCalled = true; },
      });
      // Slice 1: mounts credits adapter
      host.rop2GameSlice();
      rop2Host.credits.paint();

      let slices = 1;
      while (!rop2Host.credits.status().free && slices < 1000) {
        host.rop2GameSlice();
        rop2Host.credits.paint();
        slices++;
      }
      assert.equal(rop2Host.credits.status().free, true, `credits free at ${tc.period}ms`);
      assert.equal(creditsFinishedCalled, true, `creditsFinished called at ${tc.period}ms`);
      assert.equal(session.game.playTimeMs, tc.expectedFinal, `complete credits roll final playtime at ${tc.period}ms`);

      // Test real creditsFinished/resolveCredits and subsequent shipped script frames:
      // must advance exactly one span (tc.period), not 2x (regression check).
      const beforeSubsequent = session.game.playTimeMs;
      host.rop2GameSlice();
      rop2Host.credits.paint();
      const delta = session.game.playTimeMs - beforeSubsequent;
      assert.equal(delta, tc.period, `subsequent slice advances exactly one span (${tc.period}ms), got ${delta}`);
    }
  }

  // 4. Complete Scene 5 GameOver modal lifecycle across all selectable rates and real save bytes
  {
    for (const tc of [
      { period: 142, init: 900, expectedSaved: 8994 },
      { period: 100, init: 900, expectedSaved: 6600 },
      { period: 76,  init: 900, expectedSaved: 5232 },
      { period: 62,  init: 900, expectedSaved: 4434 },
      { period: 52,  init: 900, expectedSaved: 3864 },
      { period: 50,  init: 900, expectedSaved: 3750 },
    ]) {
      let savedAt = null;
      let savedGame = null;
      let resolvedSeamCalled = false;
      let finishedDestination = null;
      const { session, host, rop2Host } = setupGameOverHost(tc.period, tc.init, APP_SRC, {
        onFlush: (ms, game) => { savedAt = ms; savedGame = { ...game, playTimeMs: ms }; },
        onResolve: () => { resolvedSeamCalled = true; },
        onFinish: (endingId, dest) => { finishedDestination = dest; },
      });

      let slices = 0;
      let modalOpenSlice = null;
      let slice58SaveStep = null;
      let slice58SavedAt = undefined;
      let slice58Dismissed = null;
      while (savedAt === null && slices < 150) {
        host.rop2GameSlice();
        rop2Host.gameover.paint();
        slices++;
        if (modalOpenSlice === null && rop2Host.gameover.status().lastEvents.includes('modal-open')) {
          modalOpenSlice = slices;
        }
        if (slices === 58) {
          slice58SaveStep = rop2Host.gameover.status().saveStep;
          slice58SavedAt = savedAt;
          slice58Dismissed = rop2Host.gameover.dismiss();
        }
      }
      assert.equal(modalOpenSlice, 57, `modal-open at slice 57 (QuikSave_OnMsgOpen 0x45b08/0x45b28 sets saveStep 3)`);
      assert.equal(slice58SaveStep, 2, `first subsequent QuikSave render reaches saveStep 2 at slice 58 (SysMenu_ProcessSave 0x4652c/0x465ac 3->2)`);
      assert.equal(slice58SavedAt, null, `slice 58 has no write (SysMenu_ProcessSave does not save at step 3)`);
      assert.equal(slice58Dismissed, false, `slice 58 ignores dismissal (QuikSave_KeyPressed 0x45aa4 rejects saveStep != 1)`);
      assert.equal(slices, 59, `modal reaches saveStep 1 at slice 59 (SysMenu_ProcessSave 0x46560/0x46594 persists and sets step 1)`);
      assert.equal(savedAt, tc.expectedSaved, `saved play time at ${tc.period}ms`);
      assert.equal(rop2Host.gameover.status().saveStep, 1, `saveStep 1 reached at ${tc.period}ms`);

      // Verify real save bytes: playTimeMs in encoded run record at 0x1EA
      const encoded = encodeRunSave(savedGame ?? session.game);
      const decoded = decodeRunSave(encoded);
      assert.equal(decoded.playTimeMs, tc.expectedSaved, `decoded playTimeMs matches expected ${tc.expectedSaved}`);
      assert.equal(Buffer.from(encoded).readUInt32LE(0x1EA), tc.expectedSaved, `real save bytes at 0x1EA match ${tc.expectedSaved}`);

      // Dismiss modal via input
      const dismissed = rop2Host.gameover.dismiss();
      assert.equal(dismissed, true, 'modal dismiss accepted at saveStep 1');

      while (!finishedDestination && slices < 200) {
        host.rop2GameSlice();
        rop2Host.gameover.paint();
        slices++;
      }
      assert.equal(resolvedSeamCalled, true, 'gameoverResolve called');
      assert.equal(finishedDestination?.kind, 'script-resume', 'ending 11 finish destination is script-resume');
    }
  }

  // 5. Cadence carry & remount coverage for GameOver and Credits adapters
  {
    // GameOver runs at gameplay cadence (e.g. 62ms): 1 frame per slice with no spurious carry burst
    const goAdapter = createRoP2GameOverAdapter({
      content: () => contentJson,
      ctx: { fillRect: () => {} },
      assets: () => ({}),
      gameplayCadence: () => 62,
    });
    assert.equal(goAdapter.mount({ endingId: 5 }), true);
    goAdapter.tick(62); // exactly 1 frame at 62ms cadence
    assert.equal(goAdapter.status().frame, 1);
    assert.equal(goAdapter.unmount(), true);
    assert.equal(goAdapter.status().mounted, false);

    // Remount ending 7 (rewind ending)
    let rewindFinished = null;
    goAdapter.mount({
      endingId: 7,
      skipInitialClockCharge: false,
    });
    assert.equal(goAdapter.status().mounted, true);
    assert.equal(goAdapter.status().endingId, 7);
    goAdapter.tick(62);
    assert.equal(goAdapter.status().frame, 1);

    // Credits runs at gameplay cadence (e.g. 76ms): sub-slice carries cleanly and advances at cadence
    const crAdapter = createRoP2CreditsAdapter({
      content: () => contentJson,
      ctx: { fillRect: () => {} },
      assets: () => ({}),
      gameplayCadence: () => 76,
    });
    assert.equal(crAdapter.mount({ text: 'A;B;C' }), true);
    crAdapter.tick(76); // exactly 1 frame at 76ms cadence
    assert.equal(crAdapter.status().frame, 1);
    assert.equal(crAdapter.unmount(), true);
    assert.equal(crAdapter.status().mounted, false);

    crAdapter.mount({ text: 'D;E;F' });
    assert.equal(crAdapter.status().mounted, true);
    crAdapter.tick(38); // sub-slice: 38ms < 76ms -> 0 frames, carries 38ms
    assert.equal(crAdapter.status().frame, 0);
    crAdapter.tick(38); // 38 + 38 = 76ms -> 1 frame
    assert.equal(crAdapter.status().frame, 1);
  }

  // 6. Killer check: Mutant with rop2SessionTickedThisSlice = false after tick MUST FAIL
  {
    const mutantSrc = APP_SRC.replace(
      /rop2SessionTickedThisSlice = true;/,
      'rop2SessionTickedThisSlice = false;'
    );
    assert.notEqual(mutantSrc, APP_SRC, 'mutant applied');

    const { session: mSession, host: mHost } = setupGameOverHost(100, 900, mutantSrc);
    mHost.rop2GameSlice();
    // Under the mutant, slice 1 charged duplicate 100ms (900 -> 1100 instead of 1000)
    assert.equal(mSession.game.playTimeMs, 1100, 'MUTANT KILLED: host-flag mutant charged duplicate 100ms on mount slice!');
  }

  // 7. Assert host mount wiring in src/app.js
  assert.match(
    APP_SRC,
    /function ensureRoP2GameOverMount[\s\S]*?mount\(\{\s*endingId:\s*id,\s*skipInitialClockCharge:\s*rop2SessionTickedThisSlice/,
    'src/app.js ensureRoP2GameOverMount passes skipInitialClockCharge: rop2SessionTickedThisSlice'
  );
  assert.match(
    APP_SRC,
    /function ensureRoP2CreditsMount[\s\S]*?mount\(\{\s*skipInitialClockCharge:\s*rop2SessionTickedThisSlice/,
    'src/app.js ensureRoP2CreditsMount passes skipInitialClockCharge: rop2SessionTickedThisSlice'
  );
});
