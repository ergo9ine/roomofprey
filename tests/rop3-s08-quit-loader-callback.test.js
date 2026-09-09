/**
 * P3R2J-INT-01: the Quit loader (loadWhat 5) must finalize only inside an
 * admitted timer callback, never while the previous Process/Render callback is
 * still pending.
 *
 * Native (libroomofprey3.arm32, THUMB):
 *   - QuitGame_KeyPressed @0x59284, Yes arm: SM_ReleaseBgSnd @0x5942c,
 *     `mov r0, #5` @0x59430, `b LoadFrame_setLoadWhat` @0x59438/@0x6d750.
 *     The setter only stores the word (`str r0, [@loadWhat]` @0x6d764) and
 *     installs the loader element (LoadFrame_Initialize @0x6d54c, then
 *     LoadFrame_SetElementFunc @0x6d6f4). It runs no Process.
 *   - timerCB @0x7ea48: stamps the frame start @0x7ea64, calls
 *     MainFrame_Process @0x7ea68 and MainFrame_Render @0x7ea6c, flushes and
 *     polls, and only then tail-branches to MyTimer_setTimerAfterPaint
 *     @0x7eaac (rearm with live period - elapsed, floored at 10 ms @0x7e9b0).
 *   - MainFrame_Process @0x6e4d8 dispatches the current element's process
 *     callback at @0x6e510. For the loader that callback is
 *     LoadFrame_Process @0x6d8cc: it dispatches on loadWhat-1 @0x6d8ec and the
 *     load-5 arm @0x6d908 -> @0x6d974 releases the run; the common tail
 *     clears the word (`str r2, [@loadWhat]` @0x6d93c) and tail-calls
 *     LoadFrame_Finalize @0x6d944, whose nextFrame arm calls
 *     MainMenu_OnMsgOpen(1) @0x6d85c/@0x712e0.
 *   Therefore MainMenu can be installed only on a frame the kernel admitted
 *   while no earlier callback was still awaiting its render.
 *
 * Port before the fix: src/app.js consumed rop3PendingLoadWhat5 at the top of
 * the rAF pump, before the S07 `_hostCallbackPending`/`rop3SliceBusy` guard.
 * With the shipped menu-speed setting and one real notebook image still
 * loading, the following rAF cleared the loader and mounted MainMenu while the
 * previous Process/Render callback was still in flight; an ArrowDown then
 * reached the fresh main menu instead of the loader's NullKey.
 *
 * The reproducer drives the real host: title -> new game -> room 1 -> System
 * Quit Yes -> title Options, with the shipped Speed page used to raise the menu
 * frame rate. It holds only the first request of a real shipped image (browser
 * decode/network latency); no game state, callback or paint method is replaced.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { canvas, doc, flushFrames, driveUntil, ds } from './helpers/rop3-app-dom.js';
import { reachPregameLeaf } from './helpers/rop3-s07-pregame-route.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets3/manifest.json', import.meta.url), 'utf8'));
const mapRecord = manifest.records.find((record) => record.name === 'i/MGR_MAP_F');
const delayedImage = manifest.images.find((image) => image.id === mapRecord.imageIds[0]);

const BaseImage = globalThis.Image;
let holding = true;
const held = [];
globalThis.Image = class extends BaseImage {
  set src(value) {
    if (holding && String(value) === delayedImage.src) {
      held.push(() => { super.src = value; });
    } else {
      super.src = value;
    }
  }
};
const releaseDelayedImage = () => {
  holding = false;
  for (const finish of held.splice(0)) finish();
};

await import('../src/app.js');

test('P3R2J-INT-01: Quit loader waits for an admitted Process while the previous callback is pending', async (t) => {
  t.after(() => { globalThis.Image = BaseImage; });
  const key = (k) => doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
  try {
    // Enable the shipped fast-menu option through its ordinary keyboard UI
    // before the route's Options -> tab 3 -> System shortcut.
    let configured = false;
    const routeFlush = async (n) => {
      await flushFrames(n);
      if (!configured && ds().rop3TitleLeaf === 'opt') {
        configured = true;
        key('ArrowDown'); key('ArrowDown'); key('Enter');
        await flushFrames(8);
        assert.equal(ds().rop3OptPage, 'spd', 'Speed page reached through the normal Options UI');
        key('ArrowDown'); key('ArrowDown'); key('ArrowRight');
        key('Escape');
        await flushFrames(8);
        assert.equal(ds().rop3OptSel.split(',')[8], '1', 'menu-speed option enabled through the normal UI');
      }
    };
    await reachPregameLeaf({ canvas, doc, flushFrames: routeFlush, driveUntil }, 'sys');
    assert.ok(configured, 'the route passed through the Options sheet');
    assert.ok(held.length >= 1, 'the first notebook image request is still loading');
    assert.equal(ds().rop3Leaf, 'sys', 'pre-game System sheet owns the frame');

    // Up, Enter installs QuitGame; Left selects Yes (isYesNoLSel 1, dataset move:0).
    key('ArrowUp'); key('Enter');
    assert.equal(ds().rop3SysSub, 'quit', 'QuitGame_OnMsgOpen @0x526e8');
    key('ArrowLeft');
    assert.equal(ds().rop3MenuKey, 'leaf:sys:quit:move:0', 'Yes selected');
    const titleSelBefore = ds().rop3TitleSel;
    key('Enter');
    assert.equal(ds().rop3QuitGameAction, 'quit:yes', 'QuitGame_KeyPressed Yes arm @0x5942c-@0x59438');
    assert.equal(ds().rop3MenuLoadWhat, '5', 'LoadFrame_setLoadWhat(5) @0x6d764 installs the loader');

    // The image stays held, so every admitted callback remains in flight.
    // While the loader word is installed, the following rAFs must not run
    // LoadFrame_Process: the loader's NullKey element swallows the key.
    let tap = null;
    for (let i = 0; i < 8; i += 1) {
      await flushFrames(1);
      key('ArrowDown');
      tap = ds().rop3SoftkeyTap;
      if (tap === 'key:down:move') break;
    }
    assert.equal(tap, 'key:down:none',
      'LoadFrame_Process must run only in an admitted timerCB; the loader still owns the key while the previous callback is pending');
    assert.equal(ds().rop3TitleSel, titleSelBefore,
      'no MainMenu initVal ran early, so the title cursor did not move');

    // Release the real image. The pending callback completes, and the next
    // admitted frame consumes loadWhat 5 and mounts MainMenu.
    releaseDelayedImage();
    await flushFrames(8);
    key('ArrowDown');
    assert.equal(ds().rop3SoftkeyTap, 'key:down:move',
      'after the admitted Process the main menu owns input again');
    assert.equal(ds().rop3TitleSel, '1', 'MainMenu_OnMsgOpen(1) reset the cursor and DOWN moved it to 1');
  } finally {
    releaseDelayedImage();
  }
});
