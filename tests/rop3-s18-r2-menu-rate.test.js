/** S18 round 2 (V01): closing the game menu over a live choice keeps the
 *  current frame period.
 *
 * Native: GameMenu_Close @0x5671c calls EventMgr_isSelectPopup @0x41a30 first.
 * A true result branches at 0x5672c/0x56748 to EventMgr_OnMsgEvent @0x41f54;
 * that path never calls GameFrame_SetElementFunc @0x503a8, the only caller of
 * MyTimer_setFrameRateDefault @0x7e914. OptMainMenu_setValue @0x53cb4 ->
 * MyTimer_changeDefaultFps @0x7e8f4 only writes the stored default at +0x10,
 * leaving the live period at +8 untouched.
 *
 * The test executes the REAL `rop3CloseGameMenu`, `rop3SelectPopupLive` and
 * `rop3SetElementFrameRate` functions sliced from src/app.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { ROP3_OPTION_SPEED } from '../src/render/rop3/optmenu.js';
import { functionSource, hostContext } from './helpers/rop3-s18-host.js';

const noop = () => {};

function closeHost({ selectLive }) {
  let cursorReset = 0;
  let setElement = 0;
  const context = hostContext(vm, {
    canvas: { dataset: {} },
    rop3FramePeriodMs: 50,
    ROP3_OPTION_SPEED,
    rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 0], // speed index 0 = 7 fps -> 142 ms
    rop3GameStarted: true,
    rop3Shell: { menu: { ui: {}, paper: {} }, leaf: null },
    rop3: {
      session: { wait: selectLive ? 'select' : null },
      selectCmEff: () => { cursorReset += 1; },
    },
    rop3GameFrameSetElement: () => { setElement += 1; context.rop3SetElementFrameRate(); },
    rop3RenderRoomWithBand: async () => {},
    rop3Host: { audio: { handle: noop }, saves: { status: () => null, dismiss: noop } },
  }, [
    functionSource('rop3SelectPopupLive'),
    functionSource('rop3SetElementFrameRate'),
    functionSource('rop3CloseGameMenu'),
  ]);
  return { context, get cursorReset() { return cursorReset; }, get setElement() { return setElement; } };
}

test('S18-V01: GameMenu_Close over a live select keeps the 50 ms choice period', () => {
  const h = closeHost({ selectLive: true });
  assert.equal(h.context.rop3CloseGameMenu('test'), 'closed');
  assert.equal(h.setElement, 0, 'the select branch goes to EventMgr_OnMsgEvent, never GameFrame_SetElementFunc');
  assert.equal(h.context.rop3FramePeriodMs, 50, 'MyTimer_setFrameRateDefault @0x7e914 is not applied');
  assert.equal(h.cursorReset, 1, 'EventMgr_OnMsgEvent @0x41fd8 resets the cursor effect (motion 9)');
  assert.equal(h.context.canvas.dataset.rop3Menu, 'closed');
});

test('S18-V01: a normal room menu close still applies the stored default rate', () => {
  const h = closeHost({ selectLive: false });
  assert.equal(h.context.rop3CloseGameMenu('test'), 'closed');
  assert.equal(h.setElement, 1, 'no live select: the GameFrame entry applies the default');
  assert.equal(h.context.rop3FramePeriodMs, 142, '7 fps option -> 1000/7 = 142 ms at room entry');
  assert.equal(h.cursorReset, 0, 'the select-only cursor reset does not run');
});
