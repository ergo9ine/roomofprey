/** S12 round-2 — out-of-game (title Options) TimeLine key routing.
 *
 *  Native anchors:
 *   - TimeLine_KeyPressed @0x54180: GameMenu_isMovingPaperMot first, then the
 *     one-slot _iKeyCode test @0x5419c; 0x541c8 stores EVERY admitted code.
 *   - TimeLine_KeyProc @0x59f6c: 1/3 -> GameMenu_LeftRight @0x5a0bc only when
 *     _isTimeQuick == 0; -16 -> DetailMenu_Close @0x5a168/0x5a188; the default
 *     arm clears the key at 0x5a0e0.
 *   - TimeLine_KeyReleased @0x53f2c clears _iKeyCode before Proc => a
 *     press+release between frames invokes no transition.
 *
 *  Boots the REAL `?game=3` app and reaches the Options -> digit 3 TimeLine
 *  (persistent _gameMenu 1 -> 2), then drives the production keydown/keyup
 *  listeners.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bootRoP3 } from './helpers/rop3-s12-boot.js';
import { reachPregameLeaf } from './helpers/rop3-s07-pregame-route.js';

const app = await bootRoP3();
const {
  flushFrames, driveUntil, key, keyup, holdKey, ds,
} = app;
const canvasCalls = () => app.canvas.context2d.calls;

let routedOnce = false;

/** Reach pre-game TimeLine via the shipped playable route (room 1 -> Quit ->
 *  Options --1,1--> TimeLine, keeping tab 1 untouched per S07-R2-09). */
async function openTimeLine() {
  if (!routedOnce) {
    await reachPregameLeaf(app, 'timeline', { titleSkip: 'corner' });
    routedOnce = true;
    await flushFrames(12);
    return;
  }
  if (ds().rop3TitleLeaf === 'opt') {
    await holdKey('1', 8);
    await driveUntil(() => ds().rop3Leaf === 'timeline', 200, 'out-of-game timeline');
    await flushFrames(12);
  }
}

function cursorPos() {
  const m = /char:(\d+):time:(\d+)/.exec(String(ds().rop3LeafExtra));
  return m ? [Number(m[1]), Number(m[2])] : null;
}

test('[S12-06] TimeLine latches digit 0 and refuses RIGHT until KeyProc clears it', async () => {
  await openTimeLine();

  key('0'); // TimeLine_KeyPressed @0x541c8 stores 0x30
  assert.match(String(ds().rop3MenuKey), /key:0:queued$/, 'digit 0 occupies the one native slot');
  const before = cursorPos();
  assert.ok(before, 'the open timeline publishes its cursor');

  key('ArrowRight'); // TimeLine_KeyPressed @0x5419c refuses a competing press
  assert.match(String(ds().rop3MenuKey), /key:right:latched$/, 'RIGHT is refused while 0 is latched');
  assert.deepEqual(cursorPos(), before, 'no horizontal move on the refused press');

  await flushFrames(3); // TimeLine_KeyProc @0x5a0e0 clears the unused 0x30
  assert.deepEqual(cursorPos(), before, 'the default KeyProc arm keeps the cursor');
  keyup('0');
  keyup('ArrowRight');
  await flushFrames(2);
});

test('[S12-06] out-of-game 3 switches only when KeyProc consumes it; release cancels', async () => {
  if (ds().rop3Leaf !== 'timeline') await openTimeLine();
  assert.equal(ds().rop3Leaf, 'timeline');

  // Keydown alone must not leave the timeline (TimeLine_KeyPressed only latches).
  key('3');
  assert.equal(ds().rop3Leaf, 'timeline', 'no tab transition on keydown');
  assert.match(String(ds().rop3MenuKey), /key:3:queued$/, '3 waits in _iKeyCode');

  // TimeLine_KeyReleased @0x53f2c before Proc => no GameMenu_LeftRight.
  keyup('3');
  await flushFrames(3);
  assert.equal(ds().rop3Leaf, 'timeline', 'a release before Proc cancels the tab command');

  // An unreleased 3 is consumed by TimeLine_KeyProc @0x5a0bc.
  key('3');
  await flushFrames(3);
  assert.equal(ds().rop3TitleLeaf, 'opt', 'KeyProc dispatches GameMenu_LeftRight to Options');
  keyup('3');
  await flushFrames(2);
});

/** Settled Options --1--> timeline (OptMainMenu drops every key while its
 *  paper moves, rop3OptKey @src/render/rop3/optmenu.js:147, so settle first). */
async function optionsDigit1ToTimeline() {
  for (let i = 0; i < 20 && ds().rop3Leaf !== 'timeline'; i += 1) {
    key('1');
    keyup('1');
    await flushFrames(4);
  }
  assert.equal(ds().rop3Leaf, 'timeline', 'digit 1 in settled Options reopens the timeline tab');
  await flushFrames(12); // settle the timeline paper (the paint gate is 0xd)
}

test('[S12-06] a queued out-of-game tab/CLR transition paints the new owner in the same frame', async () => {
  // Native frame order: timerCB calls MainFrame_Process @0x7ea68, then
  // unconditionally MainFrame_Render @0x7ea6c, which invokes the CURRENT
  // nBASE_Render @0x6e660-0x6e66c. TimeLine_Proc @0x5a1b4 runs
  // TimeLine_KeyProc @0x59f6c in the Process phase, so a consumed 1/3
  // (GameMenu_LeftRight @0x5a0dc) or CLR (DetailMenu_Close @0x5a188) paints
  // the replacement owner before that same tick's flush @0x7ea98.
  assert.equal(ds().rop3TitleLeaf, 'opt', 'the previous test left title Options open');

  // Queued digit 3: the KeyProc frame itself must draw Options.
  await optionsDigit1ToTimeline();
  key('3');
  assert.match(String(ds().rop3MenuKey), /key:3:queued$/, '3 waits in _iKeyCode');
  canvasCalls().length = 0;
  await flushFrames(1);
  assert.equal(ds().rop3TitleLeaf, 'opt', 'KeyProc dispatches GameMenu_LeftRight to Options');
  assert.ok(canvasCalls().length > 0,
    `the transition frame paints the new owner (got ${canvasCalls().length} canvas calls)`);
  keyup('3');

  // Queued CLR: the KeyProc frame itself must draw the menu strip.
  await optionsDigit1ToTimeline();
  key('Escape');
  assert.match(String(ds().rop3MenuKey), /key:CLR:queued$/, 'CLR waits in _iKeyCode');
  canvasCalls().length = 0;
  await flushFrames(1);
  assert.equal(ds().rop3Menu, 'open', 'KeyProc runs DetailMenu_Close to the menu strip');
  assert.ok(canvasCalls().length > 0,
    `the CLR transition frame paints the menu (got ${canvasCalls().length} canvas calls)`);
  keyup('Escape');
  await flushFrames(2);
});
