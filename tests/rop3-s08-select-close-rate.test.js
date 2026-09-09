/**
 * Surface S08 Round 2 — S08-05:
 *   Closing the GameMenu over a selection must NOT apply the room frame rate.
 *   Native GameMenu_Close @0x5671c tests EventMgr_isSelectPopup @0x41a30:
 *   when true (a selection popup is parked), it tail-calls EventMgr_OnMsgEvent @0x41f54
 *   and skips GameFrame_SetElementFunc @0x503a8.
 *
 * Native ARM32 (libroomofprey3.arm32):
 *   - GameMenu_Close @0x5671c:
 *       0x56720: bl MenuFrame_ReleaseRes @0x566dc
 *       0x56724: bl EventMgr_isSelectPopup @0x41a30
 *       0x56728: cmp r0, #0
 *       0x5672c: bne 0x56744
 *       0x56730: bl GameFrame_loadFromGameMenu @0x4f90c
 *       0x56734: mov r0, #1
 *       0x56738: bl Cursor_setShow @0x34fe8
 *       0x5673c: pop {r4, lr}
 *       0x56740: b GameFrame_SetElementFunc @0x503a8
 *       0x56744: pop {r4, lr}
 *       0x56748: b EventMgr_OnMsgEvent @0x41f54
 *   - GameFrame_SetElementFunc @0x503a8 calls MyTimer_setFrameRateDefault @0x7e914 (0x503b8).
 *   - EventMgr_OnMsgEvent @0x41f54 reinstalls event callbacks and resets CM eff 9;
 *     it never calls MyTimer_setFrameRateDefault.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));
const u32 = (va) => P3BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

test('S08-05 native ELF words: GameMenu_Close branches on isSelectPopup to EventMgr_OnMsgEvent and skips GameFrame_SetElementFunc', () => {
  // GameMenu_Close @0x5671c
  assert.equal(branchTarget(0x56720), 0x566dc, '0x56720: bl MenuFrame_ReleaseRes');
  assert.equal(branchTarget(0x56724), 0x41a30, '0x56724: bl EventMgr_isSelectPopup');
  assert.equal(u32(0x56728), 0xe3500000, '0x56728: cmp r0, #0');
  assert.equal(branchTarget(0x5672c), 0x56744, '0x5672c: bne 0x56744');

  // False arm: calls GameFrame_SetElementFunc @0x503a8
  assert.equal(u32(0x5673c), 0xe8bd4010, '0x5673c: pop {r4, lr}');
  assert.equal(branchTarget(0x56740), 0x503a8, '0x56740: b GameFrame_SetElementFunc');

  // True arm (isSelectPopup != 0): calls EventMgr_OnMsgEvent @0x41f54, bypassing GameFrame_SetElementFunc
  assert.equal(u32(0x56744), 0xe8bd4010, '0x56744: pop {r4, lr}');
  assert.equal(branchTarget(0x56748), 0x41f54, '0x56748: b EventMgr_OnMsgEvent');

  // GameFrame_SetElementFunc @0x503a8 calls MyTimer_setFrameRateDefault @0x7e914
  assert.equal(branchTarget(0x503b8), 0x7e914, '0x503b8: bl MyTimer_setFrameRateDefault');
});

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

test('S08-05: Closing GameMenu over a selection preserves live frame period and skips room rate', () => {
  const codeCloseGameMenu = slice('    function rop3CloseGameMenu(via = \'close\') {', '    function rop3CloseSysSheet(');

  let setElementCalled = false;
  let cmEffArg = null;
  const canvas = { dataset: {} };

  const ctx = {
    canvas,
    rop3GameStarted: true,
    rop3FramePeriodMs: 50, // opening selection rate (20 FPS)
    rop3Shell: {
      menu: { tab: 0, ui: { gmUiState: 0 } },
      leaf: null,
    },
    rop3: {
      selectCmEff(eff) { cmEffArg = eff; },
    },
    rop3SelectPopupLive: () => true,
    rop3GameFrameSetElement() {
      setElementCalled = true;
      ctx.rop3FramePeriodMs = 142; // Room default rate at 7 FPS
    },
    rop3RenderRoomWithBand: () => Promise.resolve(),
  };

  const sandbox = vm.createContext(ctx);
  const script = `${codeCloseGameMenu}\n({ rop3CloseGameMenu });`;
  const hostObj = vm.runInContext(script, sandbox);

  // Close GameMenu while selection popup is live
  hostObj.rop3CloseGameMenu('test-close');

  // 1. rop3.selectCmEff(9) must have been called (EventMgr_OnMsgEvent resetting check sprite)
  assert.equal(cmEffArg, 9, 'selectCmEff(9) called to reset selection cursor');

  // 2. rop3GameFrameSetElement must NOT have been called: frame period must remain 50 ms
  assert.equal(setElementCalled, false, 'rop3GameFrameSetElement must not be called when selectPopupLive is true');
  assert.equal(sandbox.rop3FramePeriodMs, 50, 'live frame period must remain 50 ms (not replaced by room rate 142 ms)');

  // 3. When selection popup is NOT live, normal room resumption calls rop3GameFrameSetElement
  let normalSetElementCalled = false;
  const ctx2 = {
    canvas: { dataset: {} },
    rop3GameStarted: true,
    rop3FramePeriodMs: 50,
    rop3Shell: { menu: { tab: 0, ui: { gmUiState: 0 } }, leaf: null },
    rop3: { selectCmEff() {} },
    rop3SelectPopupLive: () => false,
    rop3GameFrameSetElement() {
      normalSetElementCalled = true;
      ctx2.rop3FramePeriodMs = 142;
    },
    rop3RenderRoomWithBand: () => Promise.resolve(),
  };
  const sandbox2 = vm.createContext(ctx2);
  const hostObj2 = vm.runInContext(script, sandbox2);
  hostObj2.rop3CloseGameMenu('test-close');
  assert.equal(normalSetElementCalled, true, 'rop3GameFrameSetElement must be called when selectPopupLive is false');
  assert.equal(sandbox2.rop3FramePeriodMs, 142, 'frame period updated to room rate when returning to normal room');
});
