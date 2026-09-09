/** S19-15: the room-arrival (op62) banner accepts the native SKIP input.
 *
 * Native rule (libroomofprey3.arm32):
 *  - EventMgr_checkTouchPoint @0x49878 non-select arm @0x498dc-@0x49908
 *    hands the touch to MainFrame_checkEventSkipKey @0x6dec4; a hit in the
 *    left softkey rect (MainFrame_checkPointSoftKey1 @0x6de58) dispatches key
 *    0x23 (`mov r0,#0x23` @0x6defc) into MainFrame_KeyPressed.
 *  - EventMgr_KeyPressed @0x49740-@0x49778 accepts 0x23 whenever the skip
 *    byte is clear (@0x49664), the event step is 0xff (@0x49754) and the
 *    battle byte [em+0x74] is 0 (@0x49760); there is NO movie/banner guard.
 *  - EventMgr_tickMovie's per-op skip arm (bl @0x49f9c -> EventMgr_movieSkip
 *    @0x49964) dispatches op 0x3e (62) to @0x49ba8, which frees the title
 *    resources and stores -1 into [em+0x41c] (@0x49bb8).
 *
 * The opening reaches that banner naturally (New Game -> tutorial -> scene 1
 * function 0 tail), so the test walks the shipped script by player input and
 * stops at the first `wait:title`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bootRoP3Host, startRoP3NewGame } from './helpers/rop3-host-boot.js';
import { walkRoP3WaitsByInput } from './helpers/rop3-wait-walk.js';

const ctx = await bootRoP3Host();
const { canvas, ds, flushFrames, key, press } = ctx;
const app = await import('../src/app.js');

await startRoP3NewGame(ctx);
await flushFrames(4);

let banner = null;
await walkRoP3WaitsByInput({
  ds, key, press, flushFrames,
  tap: (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); },
  choose: 0, maxFrames: 8000,
  until: (d) => {
    if (d.rop3State === 'wait:title' && banner === null) { banner = { ...d }; return true; }
    return false;
  },
});

test('the shipped opening reaches the scene-1 op62 banner (no injected state)', () => {
  assert.ok(banner, 'the input walk reached wait:title');
  assert.equal(banner.rop3State, 'wait:title', 'the banner owns the frame');
  assert.equal(banner.rop3Map, '1', 'the scene-1 entry banner');
  assert.equal(ds().rop3State, 'wait:title', 'still parked on the banner when the test drives input');
  assert.equal(ds().rop3HostError, undefined, 'no host error during the opening');
});

test('S19-15 skip predicate admits the title banner (left-softkey touch leg)', () => {
  // The touch branch in the host is exactly
  //   isRoP3SkipPoint(lx,ly) && rop3SkipEntryAllows(snap)
  // and the native 0x23 arm has no movie-type guard.
  assert.equal(app.isRoP3SkipPoint(10, 390), true, 'the lower-left softkey point is inside the native SKIP rect');
  assert.equal(app.rop3SkipEntryAllows({ wait: 'title', skipping: false }), true,
    'EventMgr_KeyPressed @0x49740 admits 0x23 while op62 owns the frame');
  assert.equal(app.rop3SkipEntryAllows({ wait: 'title', skipping: true }), false,
    'a held skip byte still refuses (@0x49664)');
});

test("S19-15 '#' arms the native fast-forward on the banner and frees it", async () => {
  assert.equal(ds().rop3State, 'wait:title', 'precondition: the banner still owns the frame');
  key('#');
  assert.equal(ds().rop3Skip, 'skip:0x23:1', "the '#' phone key reached the native 0x23 setter");
  assert.equal(ds().rop3SoftkeyTap, 'key:#:skip:0x23', 'the keydown router published the skip verdict');
  await flushFrames(1);
  // EventMgr_movieSkip case 0x3e @0x49ba8 stores -1 into [em+0x41c]; the next
  // tickMovie sees the byte negative and the script resumes.
  assert.notEqual(ds().rop3State, 'wait:title', 'the banner was skipped on the next EventMgr frame');
  assert.equal(ds().rop3HostError, undefined, 'the skip tick completed without a host error');
});
