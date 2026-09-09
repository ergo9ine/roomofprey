/** [P3-S21-10] A new game's lw3 load/Render runs on the next host frame.
 *
 *  Native: StartMenu_select @0x8ed88 no-save row 0 runs loadDataType(0)
 *  (@0x8ee1c) and LoadFrame_setLoadWhat(3) (@0x8ee28); setLoadWhat @0x6d750
 *  only initializes the loader (@0x6d768) and installs LoadFrame_Process/
 *  Render/NullKey (@0x6d770) — no load, no Render. The next timer frame's
 *  LoadFrame_Process @0x6d8cc handles lw3 (@0x6d964): frees the StartMenu,
 *  GameFrame_PlaytimeStart @0x6d968, loads the game resources, and Finalize
 *  @0x6d944 installs the game/event owner for that same frame's Render.
 *
 *  The test runs the production rop3Pump/rop3GameSlice/stageRoP3Opening of
 *  src/app.js: the title callback stages the opening, and the pump's next
 *  frame is the one that loads and renders it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { appFunctions, appSource } from './helpers/rop3-s21-r2-source.js';

test('S21-10: the staged new-game opening runs inside the next frame, not the input callback', async () => {
  assert.match(appSource, /newGame: \(\) => stageRoP3Opening\(\)/,
    'StartMenu activation stages the lw3 loader request instead of opening the run');
  const opened = [];
  const ctx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: false,
    rop3PumpLastTs: 0, rop3FramePeriodMs: 50,
    canvas: { dataset: {} }, performance: { now: () => 1000 }, requestAnimationFrame: () => {},
    rop3GameStarted: false, rop3SliceBusy: false, rop3Mini: null,
    rop3RoomWallPendingMs: 0, rop3PlayWallPendingMs: 0, rop3RoomWallFracMs: 0,
    rop3Shell: { menu: null, leaf: null, front: null, collection: null, titleLeaf: null },
    rop3Host: { saves: {}, audio: { poll() {} } },
    rop3: { session: { _hostPumpDeadline: 1000 }, stepMainFrame: () => {} },
    rop3PlaytimeSlice: () => {}, rop3GameMenuSlice: () => {}, rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {}, rop3QuickSaveBandSlice: () => {}, rop3MissionPopSlice: () => {},
    rop3PaintFrame: () => {},
    // The lw3 body itself (LoadFrame_Process) is the opener.
    beginRoP3Opening: async () => { opened.push('load'); return { mapId: 0, wait: 'delay' }; },
  };
  vm.runInContext(appFunctions(['rop3Pump', 'rop3GameSlice', 'rop3SyncElementFrameRate', 'rop3SyncElementFrameRate', 'stageRoP3Opening']),
    vm.createContext(ctx));
  let settled = null;
  const staged = ctx.stageRoP3Opening();
  staged.then((value) => { settled = value; });
  await new Promise(setImmediate);
  assert.equal(opened.length, 0, 'the key callback only installs the lw3 request');
  assert.equal(settled, null, 'the opening has not run before a host frame');
  ctx.rop3Pump(1000); // timerCB: LoadFrame_Process owns this frame
  for (let i = 0; i < 4; i += 1) await new Promise(setImmediate);
  assert.deepEqual(opened, ['load'], 'LoadFrame_Process runs once in the next frame');
  assert.deepEqual(settled, { mapId: 0, wait: 'delay' }, 'the start continues with the loaded opening');
  ctx.rop3Pump(1060);
  for (let i = 0; i < 4; i += 1) await new Promise(setImmediate);
  assert.deepEqual(opened, ['load'], 'no second loader frame');
});
