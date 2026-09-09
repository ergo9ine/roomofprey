/** S19-05 — New Game reserves LoadFrame 3 in the input callback; the opening runs on the NEXT timer callback.
 *
 *  Native StartMenu_select @0x8ed88, fresh-game branch @0x8ee1c-@0x8ee28: GameData_loadDataType(0)
 *  and then only LoadFrame_setLoadWhat(3). LoadFrame_setLoadWhat @0x6d750 stores loadWhat, calls
 *  Initialize (nextFrame 4) and SetElementFunc: @0x6d704-@0x6d730 install MainFrame_NullKey for both
 *  keys and LoadFrame_Process/Render, so the start menu stays on screen and takes no input.
 *  LoadFrame_Process @0x6d8cc is the timer callback that follows: @0x6d964 MainMenu_freeRes,
 *  @0x6d968 GameFrame_PlaytimeStart, @0x6d96c GameFrame_loadRes (scene 0), Finalize ->
 *  EventMgr_onMsgMapLoaded @0x6d894/@0x4c468 (the map-entry script) and that callback's Render.
 *  The port's title input path dispatched the opening itself: with the assets in cache the scene was
 *  entered and its first frame painted before any timer callback ran.
 *
 *  Drive: the real src/app.js on the fake-DOM host (tests/helpers/rop3-host-boot.js): the title
 *  taps, then NO timer frame is delivered (the rAF queue is not run) while the asset promises settle.
 *  The scene-0 entry script's first two instructions are op71 and op13[10] (a 10-tick delay), so the
 *  published state is 'title' until the opening ran and 'wait:delay' right after it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { bootRoP3Host } from './helpers/rop3-host-boot.js';

const ctx = await bootRoP3Host();
const { ds, flushFrames, driveUntil, tap, store, root } = ctx;
const { ROP3_MAINMENU_ROWS } = await import('../src/render/rop3/mainmenu.js');
const { ACT_BASE, loadTouchLayouts } = await import('../src/resources/rop3/touch-layout.js');
const settle = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

await driveUntil(() => ds().rop3TitlePhase === 'title', 600, 'title mounted');
const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/shell-records.json'), 'utf8')));
const startZone = layouts['td/T_D_MM'].pages[4].zones.find((z) => z.act === ACT_BASE + 1);
for (let i = 0; i < 30 && ds().rop3TitlePhase !== 'menu'; i += 1) {
  tap(120, 200);
  await flushFrames(14);
}
const row0 = ROP3_MAINMENU_ROWS[0].rect;
tap(Math.round(row0.x + row0.w / 2), Math.round(row0.y + row0.h / 2));
for (let i = 0; i < 40 && ds().rop3StartReady !== '1'; i += 1) {
  await flushFrames(1);
  await settle(20);
}

test('S19-05: the New Game tap runs loadDataType(0) only; no scene is entered before the next timer callback', async () => {
  assert.equal(ds().rop3StartReady, '1', 'the start paper has settled (motion 17)');
  assert.equal(ds().rop3State, 'title', 'precondition: the start menu owns the frame');
  const storeBefore = store.size;
  tap(Math.round((startZone.absX1 + startZone.absX2) / 2), Math.round((startZone.absY1 + startZone.absY2) / 2));
  // S07-R2-01: MainFrame_setTouchPoint @0x6e0f4 latches the tap; StartMenu_Render @0x8ebb8 tail @0x8ed54
  // consumes it on the render callback and calls StartMenu_select @0x8ed88 (loadDataType(0) + setLoadWhat(3)).
  assert.equal(store.size, storeBefore, 'the pointerup only latches the touch slot before StartMenu_Render');
  await flushFrames(1);
  assert.ok(store.size > storeBefore, 'StartMenu_Render @0x8ed54 -> StartMenu_select @0x8ed88 wrote GameData_loadDataType(0)');

  // The asset/microtask queue drains, but no further timer callback (rAF) is delivered: LoadFrame_Process has not run.
  const until = Date.now() + 1500;
  while (Date.now() < until) await settle(25);
  assert.equal(ds().rop3State, 'title', 'the start menu stays on screen: scene 0 is not entered by the input callback');
  assert.equal(ds().rop3VmState, 'title');
  assert.equal(ds().rop3DialogueText, undefined, 'the opening has painted nothing');
  assert.equal(ds().rop3HostError, undefined);

  // The next timer callback is LoadFrame_Process: load scene 0, run its entry script (op71, then the op13 delay), paint.
  let frames = 0;
  while (ds().rop3State === 'title' && frames < 6) {
    await flushFrames(1);
    frames += 1;
    const until2 = Date.now() + 1500;
    while (ds().rop3State === 'title' && Date.now() < until2) await settle(10);
  }
  assert.equal(ds().rop3State, 'wait:delay', 'the first timer callback runs the opening entry script up to its first yield');
  assert.equal(frames, 1, 'the opening starts on the very next timer callback (no extra initial frame)');
  assert.equal(ds().rop3HostError, undefined);
});
