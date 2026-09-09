/** Pack-2 S18 frame pump: one admitted frame per timer callback.
 *
 *  Native owner: timerCB @0x68c60 (frame start stamp, Process @0x68c80,
 *  Render @0x68c84, flush, MyTimer_setTimerAfterPaint @0x68b64) and
 *  MIDASKernelManager::timerLoop @0x80a48 (one dispatch per eligible timer;
 *  strict unsigned now+10 > deadline at 0x80a98-0x80aa4/0x80b7c-0x80b80).
 *  These tests execute the real src/app.js rop2Pump (and its one-shot owner)
 *  with the frame sinks stubbed, exactly the seam the finding names.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'acorn';

const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function sliceFunctionBody(src, name) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  for (const item of ast.body) walk(item);
  if (!found) return null;
  return src.slice(found.start, found.end);
}

const flush = async () => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); };

function harness() {
  const calls = [];
  let clock = 0;
  const owner = sliceFunctionBody(appSrc, 'rop2FrameOwnerOnce');
  const pumpBody = sliceFunctionBody(appSrc, 'rop2Pump');
  assert.ok(pumpBody, 'rop2Pump parses');
  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    rop2AppHidden: false,
    Date: { now: () => clock },
    Math, Number, Promise,
    requestAnimationFrame: () => {},
    getRoP2FrameSliceMs: () => 52,
    rop2GameSlice: (ms) => calls.push(['slice', ms]),
    rop2PaintFrame: (opts) => calls.push(['paint', opts?.scheduled === true]),
    rop2RepaintChain: Promise.resolve(),
    canvas: { dataset: {} },
    // Base-host bindings (the old carry pump): harmless no-ops at HEAD.
    rop2PumpLastTs: 0,
    rop2PumpCarry: 0,
    rop2ChargeStallSpillover: () => {},
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2FrameBusy: false,
  };
  const fn = new Function('scope', `with (scope) {\n${owner ? `${owner}\n` : ''}${pumpBody}\nreturn rop2Pump;\n}`);
  const pump = fn(scope);
  return {
    calls,
    setClock: (v) => { clock = v; },
    get due() { return scope.rop2FrameDue; },
    get sample() { return scope.rop2FrameLastSample; },
    setRepaint: (p) => { scope.rop2RepaintChain = p; },
    pump: (ts) => pump(ts),
  };
}

test('S18-02: a 250 ms visible stall runs ONE Process/Render, not four backlogged frames', async () => {
  const h = harness();
  h.setClock(1);
  h.pump(1);
  await flush();
  assert.equal(h.calls.filter((c) => c[0] === 'slice').length, 0, 'the first callback only arms the timer');

  h.setClock(251);
  h.pump(251);
  await flush();
  const slices = h.calls.filter((c) => c[0] === 'slice');
  assert.equal(slices.length, 1, 'timerCB runs exactly one frame for the expired timer');
  assert.equal(h.calls.filter((c) => c[0] === 'paint').length, 1);
  assert.equal(slices[0][1], 250, 'the frame clock sees the REAL 250 ms interval (no animation-frame debt)');
  assert.ok(h.due > 251, 'the next one-shot timer is armed from the completed frame cost');
});

test('P2L3-R02: the scheduled frame owner paints with scheduled:true', async () => {
  // HelpMenu_Render @0x485d8 consumes its parked Cancel point at the render
  // tail (0x4876c-0x48788) and Title_Render advances its Options selection;
  // both belong to the timer-owned frame, never to an input-triggered repaint.
  const h = harness();
  h.setClock(1);
  h.pump(1);
  await flush();
  h.setClock(53);
  h.pump(53);
  await flush();
  const paint = h.calls.find((c) => c[0] === 'paint');
  assert.deepEqual(paint, ['paint', true], 'rop2FrameOwnerOnce passes { scheduled: true }');
});

test('S18-02: an rAF during an in-flight paint never re-samples the frame start', async () => {
  // timerCB @0x68c60 stamps frameStart once (0x68c7c), runs Process/Render,
  // flushes and only then re-arms MyTimer_setTimerAfterPaint @0x68b64. The
  // next admitted frame's wall interval is frameStart - previous frameStart
  // (MC_knlCurrentTime @0x79b6c), so a pump callback that lands while the
  // paint promise is still pending must not touch rop2FrameLastSample.
  const h = harness();
  let resolvePaint;
  h.setRepaint(new Promise((resolve) => { resolvePaint = resolve; }));
  h.setClock(1);
  h.pump(1);
  await flush();
  assert.equal(h.calls.length, 0, 'the first callback only arms the timer');

  h.setClock(1050);
  h.pump(1050);
  await flush();
  assert.equal(h.calls.filter((c) => c[0] === 'slice').length, 1, 'the frame is admitted');
  assert.equal(h.sample, 1050, 'frameStart is stamped once');

  // The paint is still in flight when the next rAF fires.
  h.setClock(1066);
  h.pump(1066);
  await flush();
  assert.equal(h.sample, 1050, 'a busy paint must not move the frame sample');
  assert.equal(h.calls.filter((c) => c[0] === 'slice').length, 1, 'no second frame while busy');

  resolvePaint(Promise.resolve());
  await flush();
  assert.ok(h.due > 1066, 'the completed frame re-arms its own deadline');

  h.setClock(1200);
  h.pump(1200);
  await flush();
  const slices = h.calls.filter((c) => c[0] === 'slice');
  assert.equal(slices.length, 2, 'one frame per admitted timer');
  assert.equal(slices[1][1], 150, 'the next frame charges 1200-1050, not 1200-1066');
});

test('S18-18: backward wall-clock corrections stall the native frame deadline', async () => {
  // timerLoop admits with unsigned now+10 > due; due is an absolute wall
  // deadline (MC_knlSetTimer @0x79bb4 stores now+duration, currentTime
  // @0x80a14 is ftime/system_clock). rAF timestamps are monotonic and must
  // not advance the schedule.
  const h = harness();
  h.setClock(100000);
  h.pump(1000); // MyTimer_setTimer @0x68c04 arms initial +10 ms deadline (100010)
  await flush();
  assert.equal(h.calls.filter((c) => c[0] === 'slice').length, 0);

  // Admit the initial frame at 100001 so MyTimer_setTimerAfterPaint @0x68b64
  // arms the 52 ms gameplay deadline (100053).
  h.setClock(100001);
  h.pump(1001);
  await flush();
  assert.equal(h.calls.filter((c) => c[0] === 'slice').length, 1);

  h.setClock(99052); // system clock corrected 949 ms backwards, rAF keeps going
  h.pump(1052);
  await flush();
  assert.equal(h.calls.filter((c) => c[0] === 'slice').length, 1, 'no frame is processed while the wall clock is behind the deadline');

  h.setClock(100043);
  h.pump(100043);
  await flush();
  assert.equal(h.calls.filter((c) => c[0] === 'slice').length, 1, 'now+10 == due does not fire (strict >)');

  h.setClock(100044);
  h.pump(100044);
  await flush();
  assert.equal(h.calls.filter((c) => c[0] === 'slice').length, 2, 'the frame fires once time catches up');
  assert.equal(h.calls.filter((c) => c[0] === 'slice')[1][1], 43, 'the frame samples the real catch-up interval');
});

test('S18-05: the admitted frame interval is the one wall-clock charge for every owner', async () => {
  const { RoP2GameSession } = await import('../src/game/rop2/vm-rop2.js');
  const { ROP2_PACK } = await import('../src/game/registry.js');
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  session.execute({ id: 0, pc: 0 }, { opcode: 28, operands: [10], offset: 0 }); // chapter timer
  session.tick(1000); // room-idle frame after a 1 s stall
  assert.equal(session.game.playTimeMs, 1000, 'playtime banks the whole real interval');
  assert.equal(session.game.timer2.elapsedMs, 1000, 'chapter clock banks the same interval once');

  const sliceBody = sliceFunctionBody(appSrc, 'rop2GameSlice');
  assert.ok(sliceBody.includes("rop2VmFn('tick').call(rop2.session, sliceMs,"),
    'the VM tick receives the admitted frame interval');
  assert.match(sliceBody, /rop2VmFn\('accruePlayTime'\)\.call\(rop2\.session, sliceMs\)/,
    'QuickMenu/inherited-menu mini dwell bank the same interval');
  assert.match(sliceBody, /rop2Session\.minigameAdvanceClock\(sliceMs, null, \{ prePollMs: 0, deferPoll: true \}\)/,
    'the minigame PLAY clock banks the same interval exactly once');
  assert.match(sliceBody, /rop2Host\.gameover\.stepFrame\(sliceMs,/,
    'gameover frames bank the same interval');
});

test('S18-06: the room input/element handoff runs before the deadline poll', async () => {
  // GameFrame_Process @0x458b4 calls GameFrame_KeyProc @0x458e4 before
  // MainFrame_Render @0x5b80c reaches GameFrame_Render @0x45850 and its
  // drawTimer @0x45880. At exactly the deadline a latched CLR opens the
  // notebook and pauses a zero-remaining timer: no expiry may fire first.
  const { RoP2GameSession } = await import('../src/game/rop2/vm-rop2.js');
  const { ROP2_PACK } = await import('../src/game/registry.js');
  const { getSwitchEvent } = await import('../src/game/state.js');
  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  s.execute({ id: 0, pc: 0 }, { opcode: 28, operands: [3], offset: 0 }); // 180 s
  s.game.timer2.elapsedMs = 180000;
  s.tick(0, null, { deferPoll: true });
  assert.equal(getSwitchEvent(s.game, 44), 0, 'the deferred frame has not polled the deadline yet');
  assert.equal(s.game.timer2.limitMs, 180000, 'the timer is still armed for the input decision');

  const body = sliceFunctionBody(appSrc, 'rop2PollRoomTimerAfterInput');
  assert.ok(body, 'the post-input drawTimer seam exists');
  const run = (menuOpen) => {
    const scope = {
      rop2Menu: { isOpen: () => menuOpen, snapshot: () => ({ selectPopup: true }) },
      rop2Qm: { open: false }, rop2WorldSaveStep: 0, rop2Mini: null,
      rop2: { session: s }, Date, Math,
    };
    return new Function('scope', `with (scope) {\n${body}\nreturn rop2PollRoomTimerAfterInput;\n}`)(scope);
  };
  // The CLR key opened the notebook and TimerPause(1)'d the zero timer: the
  // installed GameMenu Render has no drawTimer, so no expiry.
  s.pauseGameTimer(true);
  assert.equal(run(true)(s.snapshot()), false);
  assert.equal(getSwitchEvent(s.game, 44), 0, 'a menu-owned frame never expires the chapter');
  s.pauseGameTimer(false);
  // A plain idle frame polls the same deadline only after input processing.
  assert.equal(run(false)(s.snapshot()), true);
  assert.equal(getSwitchEvent(s.game, 44), 1, 'the idle frame then expires the chapter');

  const sliceBody = sliceFunctionBody(appSrc, 'rop2GameSlice');
  assert.ok(sliceBody.indexOf('rop2GameFrameKeyProcFrame(animSnap)') < sliceBody.indexOf('rop2PollRoomTimerAfterInput('),
    'the host runs KeyProc before the drawTimer poll');
  assert.match(sliceBody, /rop2VmFn\('tick'\)\.call\(rop2\.session, sliceMs, \(\) => Date\.now\(\) - wallAt, \{ deferPoll: true, selectRenderMs \}\)/,
    'tick defers its idle poll to the post-input seam (and carries the S18-R3-02 Render-time select sample)');
});

test('S18-01: resume edge after GameFrame-origin GameMenu or world QuikSave(0) charges 0 ms to _lPlayTime', async () => {
  // Native ground (libroomofprey2.arm32):
  // - GameFrame_PlaytimePause @0x42f98: compares G[0x38] vs r0 (@0x42fb0-0x42fb8);
  //   r0 == 0 -> bl MC_knlCurrentTime @0x42fc8, strd now -> G+0x30 (@0x42fcc, 0 fold);
  //   r0 != 0 -> _lPlayTime += now - G[0x30] (@0x42fd4-0x42ffc).
  // - GameFrame_KeyProc @0x44ed0 (CLR/'7'/'9' menu) & @0x44f74 / QuikSave_OnMsgOpen
  //   @0x45b48 (world '0' QuikSave) call PlaytimePause(1).
  // - GameFrame_Process @0x458b4 (@0x458cc-0x458d4 -> @0x4593c/@0x45940): ldrb G[0x38];
  //   bne -> PlaytimePause(0), so the interval between the last owner timerCB and
  //   the first resumed GameFrame timerCB adds 0 ms to _lPlayTime.
  // - Choice-origin GameMenu (EventMgr_KeyPressed @0x3d33c/@0x3d458) and QuickMenu
  //   ('3' @0x44fc0) call TimerPause(1) only and never pause _lPlayTime.
  const binUrl = new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', import.meta.url);
  if (fs.existsSync(binUrl)) {
    const bin = fs.readFileSync(binUrl);
    const u32 = (va) => bin.readUInt32LE(va);
    assert.equal(u32(0x42fb0), 0xe1530006, 'cmp G[0x38], arg @0x42fb0');
    assert.equal(u32(0x42fcc), 0xe1c503f0, 'strd r0, [r5, #0x30] @0x42fcc (PlaytimePause(0) stamps start, 0 fold)');
    assert.equal(u32(0x44ed0), 0xebfff830, 'bl GameFrame_PlaytimePause @0x44ed0 (GameMenu open)');
    assert.equal(u32(0x44f74), 0xebfff807, 'bl GameFrame_PlaytimePause @0x44f74 (world QuikSave key)');
    assert.equal(u32(0x45b48), 0xebfff512, 'bl GameFrame_PlaytimePause @0x45b48 (QuikSave_OnMsgOpen)');
    assert.equal(u32(0x458cc), 0xe5d03038, 'ldrb r3, [r0, #0x38] @0x458cc (GameFrame_Process checks G[0x38])');
    assert.equal(u32(0x45940), 0xebfff594, 'bl GameFrame_PlaytimePause @0x45940 (GameFrame_Process unpauses with 0)');
  }

  const { RoP2GameSession } = await import('../src/game/rop2/vm-rop2.js');
  const { ROP2_PACK } = await import('../src/game/registry.js');
  const { createRoP2NativeMenu } = await import('../src/ui/rop2/menu.js');
  const { createRoP2KeyLatch, rop2TakeTouchPoint } = await import('../src/ui/rop2/keylatch.js');
  const { saveFlowSelect, saveFlowTick, saveFlowGate } = await import('../src/ui/rop2/secondary.js');
  const { ROP2_SAVE_POPUP } = await import('../src/render/rop2/secondary.js');

  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP2_PACK, clearCount: 0,
  });
  const menu = createRoP2NativeMenu();
  const latch = createRoP2KeyLatch();
  let clock = 0;

  const fnNames = [
    'rop2FrameOwnerOnce',
    'rop2Pump',
    'rop2MenuInheritsPlaytime',
    'rop2AccrueInheritedMenuPlaytime',
    'openRoP2NativeMenu',
    'openRoP2SelectMenuOverSelect',
    'publishRoP2SavePopup',
    'rop2WorldQuikSave',
    'rop2WorldSaveAdvance',
    'rop2WorldSaveModalInput',
    'rop2GameSlice',
  ];
  const extracted = fnNames.map((n) => {
    const body = sliceFunctionBody(appSrc, n);
    assert.ok(body, `${n} exists in src/app.js`);
    return body;
  }).join('\n');

  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    rop2AppHidden: false,
    Date: { now: () => clock },
    Math, Number, Promise, JSON, String,
    requestAnimationFrame: () => {},
    getRoP2FrameSliceMs: () => 52,
    installRoP2DefaultFrameRate: () => 52,
    rop2PaintFrame: () => {},
    rop2RepaintChain: Promise.resolve(),
    rop2RepaintScheduled: () => Promise.resolve(),
    rop2RepaintAfterTap: () => Promise.resolve(),
    renderRoP2MenuFrame: async () => {},
    ensureRoP2MenuArt: async () => ({}),
    rop2QuickMenuArtBlocked: () => false,
    rop2KeywordAccessBytes: () => [],
    rop2DrawBackOpen: () => {},
    rop2DrawBackStep: () => {},
    ROP2_DRAW_BACK: {},
    rop2MenuScheduledStep: () => {},
    rop2MenuAnimPending: false,
    rop2MenuLastResolvedCell: null,
    rop2MenuTouchBusy: false,
    rop2MenuTouchFrame: async () => {},
    rop2MenuRenderTailTouch: async () => {},
    rop2EventTouchFrameHead: () => {},
    rop2PreGameTouchFrameHead: () => {},
    rop2SaveTouchFrameHead: () => {},
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2PollRoomTimerAfterInput: () => false,
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    drainRoP2Audio: () => {},
    rop2QmTick: () => {},
    rop2TakeTouchPoint,
    rop2KeyLatch: latch,
    saveFlowSelect,
    saveFlowTick,
    saveFlowGate,
    ROP2_SAVE_POPUP,
    runDigest: () => ({ mapId: 0 }),
    canvas: { dataset: {} },
    rop2GameStarted: true,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2FirstDrawPending: false,
    rop2WorldOkDue: false,
    rop2WorldNav: null,
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2SessionTickedThisSlice: false,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2CollSaveJustSaved: false,
    rop2OptOverlay: null,
    rop2Mini: null,
    rop2Menu: menu,
    rop2Qm: { open: false },
    rop2CollectionHub: { tick: () => {} },
    rop2Host: {
      title: { tick: () => {} },
      select: { tick: () => {} },
      acquisition: { tick: () => {} },
      gameover: { stepFrame: () => {} },
      credits: { stepFrame: () => {} },
      audio: { handle: () => {} },
      saves: { saveRun: () => true },
    },
    rop2: {
      session,
      content: { textBanks: { 't/T_SYS': { entries: Array.from({ length: 20 }, (_, i) => `sys-${i}`) } } },
      dialogueInputBlocked: () => false,
      isScenePaintPending: () => false,
      tickGameFrameSitu: () => false,
      advanceRoomTick: () => false,
      primeFrameArt: () => {},
      noteDialogueArt: () => {},
      takeRoomCursorOkDone: () => false,
      roomCursorOkBusy: () => false,
    },
    rop2VmFn: (name) => {
      const fn = session[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    rop2PumpLastTs: 0,
    rop2PumpCarry: 0,
    rop2ChargeStallSpillover: () => {},
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2FrameBusy: false,
  };

  const api = new Function('scope', `with (scope) {\n${extracted}\nreturn { rop2Pump, openRoP2NativeMenu, openRoP2SelectMenuOverSelect, rop2WorldQuikSave, rop2WorldSaveModalInput };\n}`)(scope);

  const stepAt = async (ms) => {
    clock = ms;
    api.rop2Pump(ms);
    await flush();
    assert.equal(scope.canvas.dataset.rop2HostError, undefined, 'no host error inside rop2FrameOwnerOnce');
  };

  // Arm the frame timer at t=1000 and run one idle room frame at t=1052 (+52 ms).
  await stepAt(1000);
  assert.equal(session.game.playTimeMs, 0);
  await stepAt(1052);
  assert.equal(session.game.playTimeMs, 52, 'ordinary idle frame charges 52 ms');

  // 1) GameFrame-origin GameMenu open -> menu dwell frames -> close (incl. item-use close):
  assert.equal(await api.openRoP2NativeMenu(), true);
  assert.equal(menu.isOpen(), true);
  await stepAt(1104);
  await stepAt(1184);
  assert.equal(session.game.playTimeMs, 52, 'GameFrame-origin menu dwell charges 0 ms');
  menu.close(); // GameMenu_Close / ItemPop_setUseItemMode -> GameFrame_SetElementFunc
  await stepAt(1249); // 65 ms after last menu frame
  assert.equal(session.game.playTimeMs, 52,
    'first resumed GameFrame_Process (@0x45940 PlaytimePause(0)) charges 0 ms across the menu-close gap');
  await stepAt(1301); // next idle frame (+52 ms)
  assert.equal(session.game.playTimeMs, 104, 'subsequent GameFrame frames resume charging wall intervals');

  // 2) World QuikSave(0) open -> two ProcessSave frames -> ack -> resumed GameFrame:
  assert.equal(api.rop2WorldQuikSave(), 'quicksave:saving');
  assert.equal(scope.rop2WorldSaveStep, 3);
  await stepAt(1353); // step 3 -> 2
  await stepAt(1405); // step 2 -> 1 (saved)
  assert.equal(scope.rop2WorldSaveStep, 1);
  assert.equal(session.game.playTimeMs, 104, 'world QuikSave(0) dwell charges 0 ms');
  assert.equal(api.rop2WorldSaveModalInput(), true, 'done popup ack closes QuikSave(0)');
  assert.equal(scope.rop2WorldSaveStep, 0);
  await stepAt(1475); // 70 ms after last QuikSave frame
  assert.equal(session.game.playTimeMs, 104,
    'first resumed GameFrame_Process after QuikSave(0) close charges 0 ms');
  await stepAt(1527);
  assert.equal(session.game.playTimeMs, 156, 'next idle frame charges 52 ms');

  // 3) QuickMenu ('3' @0x44fc0) never pauses playtime: both dwell and resume charge normally.
  scope.rop2Qm.open = true;
  await stepAt(1579); // +52 ms QuickMenu dwell
  assert.equal(session.game.playTimeMs, 208, 'QuickMenu frame charges playtime');
  scope.rop2Qm.open = false;
  await stepAt(1639); // +60 ms resume frame
  assert.equal(session.game.playTimeMs, 268, 'QuickMenu close has G[0x38]==0, so the resume frame charges its full interval');

  // 4) Choice-origin GameMenu (EventMgr_KeyPressed @0x3d33c/@0x3d458) never pauses playtime.
  session.execute({ id: 0, pc: 0 }, { opcode: 65, operands: [0, 3, 4, 5, 14, 15], offset: 0 });
  assert.equal(session.wait, 'select');
  await api.openRoP2SelectMenuOverSelect(1, { quick: true });
  assert.equal(menu.isOpen(), true);
  await stepAt(1691); // +52 ms inherited choice-menu dwell
  assert.equal(session.game.playTimeMs, 320, 'choice-origin menu dwell charges inherited playtime');
  menu.close();
  await stepAt(1751); // +60 ms resumed EventMgr_Render frame
  assert.equal(session.game.playTimeMs, 380, 'choice-origin menu close has G[0x38]==0, so EventMgr_Render charges the resume interval');
});
