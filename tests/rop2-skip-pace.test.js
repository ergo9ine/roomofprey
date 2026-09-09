/**
 * Tests for S01-02: Script interpreter action timing - skip pacing parity.
 *
 * Native ground (libroomofprey2.arm32):
 * - EventMgr_KeyPressed @0x3d378 (0x3d394-0x3d398):
 *   `moveq r3, #1; strbeq r3, [r6, #0x17]; b 0x3d2cc`
 *   Sets _bSkipEvent = 1 and returns immediately. Does NOT execute any VM ticks.
 * - EventMgr_Render @0x3fb08:
 *   `0x3fb5c: bl EventMgr_tickEvent` advances ONE event batch per scheduled 50ms frame.
 *   `0x3fb6c-0x3fb74: ldrb r3, [r6, #0x17]; cmp r3, #0; bne 0x3fc98`
 *   If _bSkipEvent != 0, exits immediately without drawing rooms, textboxes or sprites.
 * - EventMgr_onFunctions @0x3e9c0 / EventMgr_setEffectImage @0x3e8b0:
 *   - op11 (@0x3e9ac): bl freeAllSpr; mov r0, #0 -> returns 0 (yield) always.
 *   - op12 (@0x3e97c): mov r0, #0 -> returns 0 (yield) always.
 *   - op13 (@0x3e8e8): bl EventMgr_stopSkip (@0x3960c clears +0x17 to 0).
 *   - op14 (@0x3e930-0x3e974): mov r0, #1 -> routes to skip epilogue @0x3eb4c (returns 1 when skipping, 0 when not).
 * - Shipped Scene 0 Function 24 (opening cutscene):
 *   Starting at offset 17 (20-frame delay), skipping takes EXACTLY 9 frames to reach op13 (offset 186/191):
 *   Frame 1 stops at op12 (offset 77).
 *   Frames 2-8 stop at intermediate op12 and op11 yields (offsets 99, 121, 136, 140, 147, 162, 166).
 *   Frame 9 reaches op13 and clears skipping.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';
import { driveRoP2MovieSkip } from '../src/ui/rop2/host/skip.js';
import { drainSkipDrive } from '../src/game/rop2/boot.js';
import { rop2SkyIgnoresHash } from '../src/game/rop2/sky.js';
import { createRoP2KeyLatch } from '../src/ui/rop2/keylatch.js';
import { rop2NativeKeyForBrowserKey, rop2KeyIntent } from '../src/ui/rop2/keys.js';
import { APP_SRC, buildHostHarness } from './helpers/rop2-host-test-harness.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (buf, va) => buf.readUInt32LE(va);

test('S01-02: native ARM disassembly verifies skip key and render timing', () => {
  // EventMgr_KeyPressed @0x3d378 '#': cmp r5, #0x23
  assert.equal(u32(P2BIN, 0x3d378), 0xe3550023, 'cmp r5, #0x23 @0x3d378');
  // 0x3d394: moveq r3, #1
  assert.equal(u32(P2BIN, 0x3d394), 0x03a03001, 'moveq r3, #1 @0x3d394');
  // 0x3d398: strbeq r3, [r6, #0x17]
  assert.equal(u32(P2BIN, 0x3d398), 0x05c63017, 'strbeq r3, [r6, #0x17] @0x3d398 (_bSkipEvent = 1)');

  // EventMgr_Render @0x3fb5c: bl EventMgr_tickEvent
  assert.equal(u32(P2BIN, 0x3fb5c), 0xebffffa8, 'bl EventMgr_tickEvent @0x3fb5c');
  // 0x3fb6c: ldrb r3, [r6, #0x17]
  assert.equal(u32(P2BIN, 0x3fb6c), 0xe5d63017, 'ldrb r3, [r6, #0x17] @0x3fb6c');
  // 0x3fb70: cmp r3, #0
  assert.equal(u32(P2BIN, 0x3fb70), 0xe3530000, 'cmp r3, #0 @0x3fb70');
  // 0x3fb74: bne #0x3fc98 (skip render exit)
  assert.equal(u32(P2BIN, 0x3fb74), 0x1a000047, 'bne 0x3fc98 @0x3fb74 (exit render without drawing)');

  // EventMgr_stopSkip @0x3960c: strb r3, [r2, #0x17]
  assert.equal(u32(P2BIN, 0x39620), 0xe5c23017, 'strb r3, [r2, #0x17] @0x39620 (_bSkipEvent = 0)');

  // op11 @0x3e9b0: mov r0, #0
  assert.equal(u32(P2BIN, 0x3e9b0), 0xe3a00000, 'mov r0, #0 @0x3e9b0 (op11 returns 0)');
  // op12 @0x3e9a4: mov r0, #0
  assert.equal(u32(P2BIN, 0x3e9a4), 0xe3a00000, 'mov r0, #0 @0x3e9a4 (op12 returns 0)');
  // op14 @0x3e970: mov r0, #1
  assert.equal(u32(P2BIN, 0x3e970), 0xe3a00001, 'mov r0, #1 @0x3e970 (op14 returns 1)');
});

function loadTestScenario() {
  const mapsPath = fs.existsSync(path.join(ROOT, 'public', 'assets2', 'maps.json'))
    ? path.join(ROOT, 'public', 'assets2', 'maps.json')
    : path.join(ROOT, '.analysis', 'rop2', 'assets', 'maps.json');
  const maps = JSON.parse(fs.readFileSync(mapsPath, 'utf8'));
  const scenario = loadRoP2Scenario(maps);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  return new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }], [43, { w: 240, h: 400 }]]),
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
}

test('S01-02: Scene 0 Function 24 requires exactly 9 interpreter frames to reach op13', () => {
  const session = loadTestScenario();
  session.loadMap(0);

  // Advance opening until it parks on function 24's 20-frame delay
  while (session.wait !== 'delay') session.tick();
  assert.equal(session.wait, 'delay');

  session.setSkipEvent(true);
  assert.equal(session.skipping, true);

  const perFrameWait = [];
  const perFramePc = [];
  let frameCount = 0;

  while (session.skipping) {
    frameCount++;
    session.tick();
    perFrameWait.push(session.wait);
    perFramePc.push(session.funcQueue[0]?.pc);
  }

  // Exactly 9 frames are required in native ARM (verify02-native.json)
  assert.equal(frameCount, 9, 'Scene 0 f24 delay requires exactly 9 frames to reach op13');
  // Frames 1-8 all stop on yield (op12/op11)
  assert.deepEqual(perFrameWait.slice(0, 8), Array(8).fill('yield'), 'frames 1-8 yield on op12/op11');
  // Frame 9 executes op13 which clears skipping
  assert.equal(session.skipping, false, 'frame 9 op13 clears skipping');
  // PC progression matches native f24 opcodes (offsets 77, 99, 121, 136, 140, 147, 162, 166, 191)
  assert.deepEqual(perFramePc, [19, 22, 25, 28, 29, 31, 35, 37, 41]);
});

test('S01-02: driveRoP2MovieSkip advances at most one native event batch per call', () => {
  const session = loadTestScenario();
  session.loadMap(0);

  while (session.wait !== 'delay') session.tick();
  assert.equal(session.wait, 'delay');

  // Single press / frame call
  const out1 = driveRoP2MovieSkip(session);
  assert.equal(out1.steps, 1, 'one call advances exactly 1 native event batch');
  assert.equal(out1.wait, 'yield', 'stopped at op12 yield without synchronous draining');
  assert.equal(out1.skipping, true, 'skip holds for subsequent frames');
  assert.equal(out1.idle, false);

  // Next frame call
  const out2 = driveRoP2MovieSkip(session);
  assert.equal(out2.steps, 1, 'subsequent frame advances 1 batch');
  assert.equal(out2.wait, 'yield');
  assert.equal(out2.skipping, true);
});

test('S01-02: drainSkipDrive does not synchronously drain post-stop effects', () => {
  const session = loadTestScenario();
  session.loadMap(0);

  while (session.wait !== 'dialogue') session.tick();
  assert.equal(session.wait, 'dialogue');

  // Under dialogue skip, reaching op13 stops without burning subsequent effect frames
  const driven = drainSkipDrive(session);
  assert.equal(driven.skipping, false, 'skip flag cleared at op13');
  // The wait immediately after op13 is 'yield' (not synchronously drained to idle or dialogue)
  assert.equal(session.wait, 'yield', 'post-stop yield wait is preserved across real frames');
});

function extractRoP2MovieSkipArm(src) {
  const start = src.indexOf('async function rop2MovieSkipArm(snap)');
  const end = src.indexOf('async function handleRoP2SoftkeyTap(event)', start);
  const fnBody = src.slice(start, end);
  return new Function(
    'rop2', 'rop2SkyIgnoresHash', 'canvas',
    `let rop2DialoguePaging = null;\nreturn (${fnBody});`
  );
}

function setupSkipPaceHost(customSrc = APP_SRC, latchOverrides = {}) {
  const session = loadTestScenario();
  session.loadMap(0);
  while (session.wait !== 'delay') session.tick();
  assert.equal(session.wait, 'delay');
  assert.equal(session.funcQueue[0].pc, 4);
  assert.equal(session.funcQueue[0].instructions[4].offset, 19);

  const canvas = { dataset: {} };
  const rop2KeyLatch = createRoP2KeyLatch();
  const rop2 = { session, advanceRoomTick: () => false };
  const rop2Host = {
    title: { tick() {} },
    select: { tick() {} },
    acquisition: { tick() {} },
    gameover: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    credits: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    audio: { noteGesture() {}, handle() {} },
  };
  const rop2Hud = {
    eventZones: {
      left: { x0: 0, x1: 40, y0: 383, y1: 398 },
      right: { x0: 198, x1: 238, y0: 383, y1: 398 },
    },
  };
  const factory = buildHostHarness(customSrc, latchOverrides);
  const host = factory(
    rop2, canvas, rop2KeyLatch, rop2Host, rop2Hud,
    { isOpen: () => false }, { open: false }, 0, rop2SkyIgnoresHash, { isCurrent: () => true }, 1,
    rop2NativeKeyForBrowserKey, rop2KeyIntent
  );

  return { session, host, rop2KeyLatch, canvas };
}

test('S01-02: host key and touch skip arming executes zero input-time ticks and one scheduled tick', async () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.doesNotMatch(appSrc, /driveRoP2MovieSkip\s*\(/, 'rop2MovieSkipArm never calls driveRoP2MovieSkip synchronously');
  const makeSkipArm = extractRoP2MovieSkipArm(appSrc);

  // 1. Production keydown '#' through actual onKeydown and rop2GameSlice
  {
    const { session, host } = setupSkipPaceHost();
    const mainFrameAtInput = session.gameFrameCount;

    // Keydown '#' arrives at input time
    host.onKeydown({ key: '#', target: null, preventDefault() {}, stopPropagation() {} });
    assert.equal(session.skipping, true, 'skip is armed on the session');
    assert.equal(session.wait, 'delay', 'wait is untouched at input time (zero ticks)');
    assert.equal(session.funcQueue[0].pc, 4, 'f24 byte 19 unchanged at input time');
    assert.equal(session.gameFrameCount, mainFrameAtInput, 'MainFrame untouched at input time');

    // Scheduled outer frame (rop2GameSlice) services the first batch
    host.rop2GameSlice();
    assert.equal(session.wait, 'yield', 'scheduled frame advanced to op12 yield');
    assert.equal(session.funcQueue[0].instructions[session.funcQueue[0].pc].offset, 77, 'first batch reaches byte 77');
    assert.equal(session.gameFrameCount, mainFrameAtInput + 1, 'one MainFrame increment on scheduled frame');

    // Walk all remaining 8 batch boundaries through rop2GameSlice
    const boundaries = [99, 121, 136, 140, 147, 162, 166, 191];
    for (const b of boundaries) {
      host.rop2GameSlice();
      const curIns = session.funcQueue[0]?.instructions[session.funcQueue[0]?.pc];
      assert.equal(curIns.offset, b, `reached batch boundary ${b}`);
    }
    assert.equal(session.skipping, false, 'op13 at byte 191 cleared skipping');
  }

  // 2. Queued touch right softkey through routeRoP2LogicalTap and rop2GameSlice
  {
    const { session, host, rop2KeyLatch } = setupSkipPaceHost();
    const mainFrameAtInput = session.gameFrameCount;

    // Tap right softkey arrives at input time (220, 390)
    await host.routeRoP2LogicalTap(220, 390);
    assert.equal(session.skipping, false, 'touch press does not arm skip at input time');
    assert.equal(session.wait, 'delay', 'wait untouched at tap time');
    assert.equal(session.funcQueue[0].pc, 4, 'f24 byte 19 unchanged at tap time');
    assert.equal(session.gameFrameCount, mainFrameAtInput, 'MainFrame untouched at tap time');
    assert.deepEqual(rop2KeyLatch.touch, { x: 220, y: 390 }, 'touch point latched in production latch.touch');

    // Scheduled outer frame consumes touch at frame head, arms skip, and runs one tick
    host.rop2GameSlice();
    await Promise.resolve(); // flush async rop2EventTouchFrame
    assert.equal(rop2KeyLatch.touch, null, 'production latch.touch consumed at frame head');
    assert.equal(session.skipping, true, 'skip armed by frame head');
    assert.equal(session.wait, 'yield');
    assert.equal(session.funcQueue[0].instructions[session.funcQueue[0].pc].offset, 77, 'reaches byte 77 on scheduled frame');
    assert.equal(session.gameFrameCount, mainFrameAtInput + 1, 'one MainFrame increment on scheduled frame');

    // Walk remaining 8 batch boundaries
    const boundaries = [99, 121, 136, 140, 147, 162, 166, 191];
    for (const b of boundaries) {
      host.rop2GameSlice();
      const curIns = session.funcQueue[0]?.instructions[session.funcQueue[0]?.pc];
      assert.equal(curIns.offset, b, `reached batch boundary ${b}`);
    }
    assert.equal(session.skipping, false, 'op13 at byte 191 cleared skipping');
  }

  // 3. Killer check: Mutant that doubles VM tick in rop2GameSlice MUST FAIL
  {
    const tickCall = "rop2VmFn('tick').call(rop2.session, sliceMs, () => Date.now() - wallAt, { deferPoll: true, selectRenderMs });";
    const doubleTickSrc = APP_SRC.replace(tickCall, `${tickCall} ${tickCall}`);
    assert.notEqual(doubleTickSrc, APP_SRC, 'mutant applied');

    const { session: mSession, host: mHost } = setupSkipPaceHost(doubleTickSrc);
    mHost.onKeydown({ key: '#', target: null, preventDefault() {}, stopPropagation() {} });
    mHost.rop2GameSlice();
    // Under doubled tick, scheduled frame reaches byte 99 instead of byte 77!
    const offset = mSession.funcQueue[0]?.instructions[mSession.funcQueue[0]?.pc]?.offset;
    assert.equal(offset, 99, 'MUTANT KILLED: doubled tick jumped past byte 77 to byte 99!');
  }

  // 4. Killer check: Production-latch mutant (dropping touches via rop2SetTouchPoint => false) MUST FAIL
  {
    const { session: mTouchDropSession, host: mTouchDropHost, rop2KeyLatch: mTouchDropLatch } = setupSkipPaceHost(
      APP_SRC,
      { setTouchPoint: () => false }
    );
    await mTouchDropHost.routeRoP2LogicalTap(220, 390);
    assert.equal(mTouchDropLatch.touch, null, 'mutant dropped touch point');
    mTouchDropHost.rop2GameSlice();
    await Promise.resolve();
    // Under touch-drop mutant, skip is NOT armed and f24 stays at byte 19 (does not reach byte 77)
    assert.equal(mTouchDropSession.skipping, false, 'MUTANT KILLED: touch-drop mutant did not arm skip!');
    assert.equal(mTouchDropSession.funcQueue[0].instructions[mTouchDropSession.funcQueue[0].pc].offset, 19, 'MUTANT KILLED: touch-drop mutant did not reach byte 77!');
  }

  // 5. Negative control: eager skip ticking in rop2MovieSkipArm
  {
    const eagerBody = appSrc.slice(
      appSrc.indexOf('async function rop2MovieSkipArm(snap)'),
      appSrc.indexOf('async function handleRoP2SoftkeyTap(event)')
    ).replace("return 'start-skip';", "session.tick(50);\nreturn 'start-skip';");

    const makeEagerSkipArm = new Function(
      'rop2', 'rop2SkyIgnoresHash', 'canvas',
      `let rop2DialoguePaging = null;\nreturn (${eagerBody});`
    );

    const session = loadTestScenario();
    session.loadMap(0);
    while (session.wait !== 'delay') session.tick();

    const canvas = { dataset: {} };
    const rop2 = { session };
    const eagerArm = makeEagerSkipArm(rop2, rop2SkyIgnoresHash, canvas);

    // Under eager skip arm, PC moves eagerly at input time
    await eagerArm(session.snapshot());
    assert.notEqual(session.funcQueue[0].pc, 4, 'eager skip arm incorrectly moved PC at input time');
    assert.equal(session.funcQueue[0].pc, 19, 'eager skip arm jumped to byte 77 at input time');
  }

  // 5. Production host wiring assertions in src/app.js
  assert.match(
    appSrc,
    /if \(hashSnap && !hashSnap\.error && hashSnap\.skipping !== true\) \{[\s\S]*?void rop2MovieSkipArm\(hashSnap\)/,
    'src/app.js keydown # invokes rop2MovieSkipArm'
  );
  assert.match(
    appSrc,
    /if \(isPointInRoP2Zone\(hudEvent\.right, lx, ly\)\) \{[\s\S]*?verdict = await rop2MovieSkipArm\(snap\);/,
    'src/app.js touch right softkey invokes rop2MovieSkipArm'
  );
});

test('S18-03: skipped event frames charge the running chapter countdown in wall time', async () => {
  // Native ground (libroomofprey2.arm32):
  // - GameFrame_getCurRemainTime @0x43058: when G[0x28]==0 (@0x43060-0x4306c),
  //   remain = G[0x10]+G[0x18]-G[0x20]-MC_knlCurrentTime() (@0x4308c-0x430b8),
  //   pure wall-clock without consulting _bSkipEvent (em[0x17]).
  // - EventMgr_KeyPressed '#' arm (@0x3d378-0x3d398) sets em[0x17]=1 only and
  //   none of the 18 GameFrame_TimerPause @0x430c0 callers sit on movieSkip.
  assert.equal(u32(P2BIN, 0x43060), 0xe5d03028, 'ldrb r3, [r0, #0x28] @0x43060 (only G[0x28] gates remain)');
  assert.equal(u32(P2BIN, 0x43094), 0xeb00dab4, 'bl MC_knlCurrentTime @0x43094');
  assert.equal(u32(P2BIN, 0x430ac), 0xe0522000, 'subs r2, r2, r0 @0x430ac (live wall time subtracted)');

  function setupScene126AtPostTimerDialogue() {
    const session = loadTestScenario();
    session.loadMap(126); // chunk 0 runs pre-timer dialogues -> op28[3] (180 s chapter timer, unpaused) -> op43[255,10]

    const canvas = { dataset: {} };
    const rop2KeyLatch = createRoP2KeyLatch();
    const rop2 = { session, advanceRoomTick: () => false };
    const rop2Host = {
      title: { tick() {} },
      select: { tick() {} },
      acquisition: { tick() {} },
      gameover: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
      credits: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
      audio: { noteGesture() {}, handle() {} },
    };
    const rop2Hud = {
      eventZones: {
        left: { x0: 0, x1: 40, y0: 383, y1: 398 },
        right: { x0: 198, x1: 238, y0: 383, y1: 398 },
      },
    };
    const host = buildHostHarness()(
      rop2, canvas, rop2KeyLatch, rop2Host, rop2Hud,
      { isOpen: () => false }, { open: false }, 0, rop2SkyIgnoresHash, { isCurrent: () => true }, 1,
      rop2NativeKeyForBrowserKey, rop2KeyIntent,
    );
    host.setSliceMs(52);

    let guard = 0;
    while (!(session.game.timer2.limitMs === 180000 && session.wait === 'dialogue')) {
      if (guard++ > 500) throw new Error(`Scene 126 did not reach post-timer dialogue (wait=${session.wait})`);
      if (session.wait === 'dialogue') {
        session.advanceDialogue();
      } else {
        host.rop2GameSlice(52);
      }
    }
    assert.equal(session.game.timer2.limitMs, 180000, 'Scene 126 op28[3] armed 180 s chapter timer');
    assert.equal(session.game.timer2.paused, false, 'chapter timer remains unpaused at Scene 126 op43[255,10]');
    return { session, host };
  }

  // 1) Key '#' over Scene 126 dialogue: every skipped event frame charges 52 ms to BOTH playTimeMs and timer2.elapsedMs.
  {
    const { session, host } = setupScene126AtPostTimerDialogue();
    const playBefore = session.game.playTimeMs;
    const chapterBefore = session.game.timer2.elapsedMs;

    host.onKeydown({ key: '#', target: null, preventDefault() {}, stopPropagation() {} });
    assert.equal(session.skipping, true, 'real onKeydown # raises _bSkipEvent');
    assert.equal(session.game.timer2.elapsedMs, chapterBefore, 'no input-time charge');

    let skipFrames = 0;
    while (session.skipping) {
      if (skipFrames > 50) throw new Error('skip loop did not terminate');
      const prevChapter = session.game.timer2.elapsedMs;
      const prevPlay = session.game.playTimeMs;
      host.rop2GameSlice(52);
      skipFrames += 1;
      assert.equal(session.game.playTimeMs - prevPlay, 52, `skip frame ${skipFrames} charges playTimeMs`);
      assert.equal(session.game.timer2.elapsedMs - prevChapter, 52, `skip frame ${skipFrames} charges chapter timer2.elapsedMs`);
    }
    assert.ok(skipFrames >= 1, 'Scene 126 chunk 0 ran at least one skipped event frame');
    assert.equal(session.game.timer2.elapsedMs - chapterBefore, skipFrames * 52,
      'skipped event frames charge full wall time to the running chapter timer');
    assert.equal(session.game.playTimeMs - playBefore, skipFrames * 52);
  }

  // 2) Right-softkey SKIP tap (220, 390) over Scene 126 dialogue also charges the skipped frame.
  {
    const { session, host } = setupScene126AtPostTimerDialogue();
    const chapterBefore = session.game.timer2.elapsedMs;
    await host.routeRoP2LogicalTap(220, 390);
    host.rop2GameSlice(52);
    await Promise.resolve();
    assert.equal(session.game.timer2.elapsedMs - chapterBefore, 52,
      'softkey-skipped event frame charges 52 ms to the running chapter timer');
  }
});
