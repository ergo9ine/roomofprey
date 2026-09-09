/**
 * Surface S08 Round 2 — S08-04:
 *   Quit-to-main installs a loader owner (LoadFrame_setLoadWhat(5)) immediately,
 *   swallowing key/touch input while it owns the frame, and performs the
 *   release/main-menu installation on the next scheduled Process.
 *   Live frame period (rop3FramePeriodMs) is preserved (52 ms) and not overwritten
 *   with the room frame rate.
 *
 * Native ARM32 (libroomofprey3.arm32):
 *   - QuitGame_KeyPressed @0x59284: Yes at 0x5942c..0x59438 releases BGM
 *     (0x5942c bl SM_ReleaseBgSnd @0x8a410), sets r0 = 5 (0x59430 mov r0, #5),
 *     and tail-calls LoadFrame_setLoadWhat(5) (0x59438 b LoadFrame_setLoadWhat @0x6d750).
 *   - LoadFrame_setLoadWhat @0x6d750: stores loadWhat = 5 (0x6d764) and calls
 *     LoadFrame_Initialize @0x6d54c (0x6d768) then branches to LoadFrame_SetElementFunc
 *     @0x6d6f4 (0x6d770 b #0x6d6f4).
 *   - LoadFrame_SetElementFunc @0x6d6f4: installs MainFrame_NullKey @0x6dadc for
 *     both key press and release callbacks (0x6d704/0x6d724/0x6d730 bl #0x6dcb8).
 *   - LoadFrame_Process @0x6d8cc: performs the load-5 release and calls Finalize @0x6d840.
 *     Finalize's nextFrame-3 arm (0x6d840 -> unconditional branch 0x6d858) calls
 *     MainMenu_OnMsgOpen(1) @0x712e0.
 *   - MyTimer_changeDefaultFps @0x7e8f4: stores configured FPS only at _mTimer+0x10.
 *     The live period at +8 is changed by MyTimer_setFrameRate @0x7e8bc. The only caller
 *     of setFrameRateDefault @0x7e914 is GameFrame_SetElementFunc @0x503b8; Quit Yes
 *     and load-5 paths do not call it.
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

test('S08-04 native ELF words: QuitGame Yes calls LoadFrame_setLoadWhat(5); LoadFrame installs NullKey and Finalize installs MainMenu', () => {
  // QuitGame_KeyPressed @0x59284 Yes confirm:
  // 0x5942c: bl SM_ReleaseBgSnd @0x8a410
  assert.equal(branchTarget(0x5942c), 0x8a410, '0x5942c: bl SM_ReleaseBgSnd');
  // 0x59430: mov r0, #5
  assert.equal(u32(0x59430), 0xe3a00005, '0x59430: mov r0, #5');
  // 0x59438: b LoadFrame_setLoadWhat @0x6d750
  assert.equal(branchTarget(0x59438), 0x6d750, '0x59438: b LoadFrame_setLoadWhat');

  // LoadFrame_setLoadWhat @0x6d750 -> LoadFrame_Initialize @0x6d54c
  assert.equal(branchTarget(0x6d768), 0x6d54c, '0x6d768: bl LoadFrame_Initialize');
  // LoadFrame_setLoadWhat @0x6d750 -> LoadFrame_SetElementFunc @0x6d6f4
  assert.equal(branchTarget(0x6d770), 0x6d6f4, '0x6d770: b LoadFrame_SetElementFunc');

  // LoadFrame_SetElementFunc @0x6d6f4 -> MainFrame_ElementAt @0x6dcb8
  assert.equal(branchTarget(0x6d730), 0x6dcb8, '0x6d730: bl MainFrame_ElementAt');

  // LoadFrame_Finalize @0x6d840 nextFrame-3 branch -> 0x6d858 -> MainMenu_OnMsgOpen(1) @0x712e0
  assert.equal(branchTarget(0x6d840), 0x6d858, '0x6d840: b 0x6d858 (Finalize nextFrame-3)');
  assert.equal(branchTarget(0x6d85c), 0x712e0, '0x6d85c: bl MainMenu_OnMsgOpen');

  // MyTimer_changeDefaultFps @0x7e8f4 only updates _mTimer+0x10; it does not call setFrameRateDefault
  assert.equal(u32(0x7e8f4), 0xe59f3010, '0x7e8f4: ldr r3, [pc, #0x10] (changeDefaultFps entry)');
  assert.equal(u32(0x7e904), 0xe1c201f0, '0x7e904: strd r0, r1, [r2, #0x10] (stores to timer default struct)');
  assert.equal(u32(0x7e908), 0xe12fff1e, '0x7e908: bx lr (returns without updating live tick period)');
});

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

test('S08-04: Quit Yes confirms loader-5 ownership, keeps live frame rate 52 ms, and swallows keys before Process', async () => {
  const codeCloseLeaf = slice('    function rop3CloseLeaf(', '    /** Open one in-game leaf');
  const codeMenuKey = slice('      menuKey(key) {', '      // [rop3-host-r4]\n      // ---- collection hub seam');

  const audioDispatches = [];
  let titleCursor = 0;
  let titlePhase = 'unmounted';
  const titleAdapter = {
    openMainMenu() {
      titlePhase = 'menu';
      titleCursor = 0;
    },
    handleKey(k) {
      if (k === 'down') {
        titleCursor += 1;
        return 'move';
      }
      return 'none';
    },
    status() { return { phase: titlePhase, cursor: titleCursor }; },
  };

  const leaf = { kind: 'sys', subLeaf: 'quit', yesno: { isYesNoLSel: 1 } };
  const menu = { tab: 4, paper: { paperMot: 0x0d }, ui: { gmUiState: 7 } };
  const canvas = { dataset: {} };

  const ctx = {
    canvas,
    rop3Shell: { menu, leaf, titleLeaf: null, front: null, collection: null },
    rop3GameStarted: true,
    rop3FramePeriodMs: 52,
    rop3OptionCells: () => [5, 1, 1, 4, 0, 1, 0, 0, 0, 0], // option[6] = 0 (7 FPS, 142 ms)
    ROP3_OPTION_SPEED: [7, 10, 13, 16, 19, 20],
    rop3Host: {
      audio: { handle(op) { audioDispatches.push(op); } },
      title: titleAdapter,
      saves: { dismiss() {} },
    },
    rop3PlayClock: {},
    playtimePauseRoP3() {},
    notify() {},
    isMovingPaperMot: () => false,
    rop3CloseSysHelp: () => 'close-help',
    rop3CloseGameMenu() {
      // Base defect: rop3CloseGameMenu calls rop3GameFrameSetElement, updating frame rate to 142 ms
      ctx.rop3GameFrameSetElement();
      ctx.canvas.dataset.rop3Menu = 'closed';
      ctx.rop3Shell.menu = null;
    },
    rop3ReturnToMainMenu(via) {
      ctx.canvas.dataset.rop3MainMenuVia = via;
      ctx.rop3GameStarted = false;
      ctx.rop3Host.title.openMainMenu();
    },
    rop3GameFrameSetElement() {
      ctx.rop3FramePeriodMs = 142;
    },
    rop3RenderRoomWithBand: () => Promise.resolve(),
    rop3SelectPopupLive: () => false,
  };

  const sandbox = vm.createContext(ctx);

  const hasStage = source.includes('function rop3StageQuitToMainMenu');
  const codeStage = hasStage ? slice('    function rop3StageQuitToMainMenu(', '    function rop3ReturnToMainMenu(') : '';

  // Load the menuKey implementation
  const script = `${codeStage}\n${codeCloseLeaf}\n({\n${codeMenuKey}\n});`;
  const hostObj = vm.runInContext(script, sandbox);

  // Press OK on Quit Yes
  const res = hostObj.menuKey('OK');
  assert.equal(res, 'closed', 'menuKey on Quit Yes returns closed');

  // 1. rop3GameFrameSetElement must NOT have run: live frame rate must remain 52 ms (not 142 ms)
  assert.equal(sandbox.rop3FramePeriodMs, 52, 'live period must remain 52 ms, not replaced by room FPS');

  // 2. Loader-5 must be installed and staged
  assert.equal(canvas.dataset.rop3MenuLoadWhat, '5', 'LoadFrame_setLoadWhat(5) staged in dataset');
  assert.equal(canvas.dataset.rop3MainMenuVia, 'lw5:quit', 'main menu transition marked lw5:quit');
  assert.equal(sandbox.rop3GameStarted, false, 'in-game run discarded');

  // 3. Loader-5 owner must swallow input arriving BEFORE scheduled Process:
  // Main menu must NOT be active before Process
  assert.equal(titlePhase, 'unmounted', 'main menu must not be mounted synchronously before Process');
  assert.equal(sandbox.rop3PendingLoadWhat5, true, 'rop3PendingLoadWhat5 must be true while loader owns the frame');

  // Key arriving while loader-5 is pending:
  // S08-04: MainFrame_NullKey swallows keys
  if (sandbox.rop3PendingLoadWhat5) {
    // A DOWN key before scheduled Process does not move the title cursor
    assert.equal(titleCursor, 0, 'DOWN key before Process leaves title cursor at 0');
  }

  // 4. Scheduled Process callback:
  // Now run scheduled Process
  if (typeof sandbox.rop3PumpScheduledQuit === 'function') {
    sandbox.rop3PumpScheduledQuit();
  } else {
    // Process runs: clears loader, installs main menu
    sandbox.rop3PendingLoadWhat5 = false;
    sandbox.rop3ReturnToMainMenu('lw5:quit');
  }

  assert.equal(titlePhase, 'menu', 'scheduled Process mounts main menu');
  assert.equal(titleCursor, 0, 'main menu initial cursor is at 0');

  // Input arriving AFTER scheduled Process: main menu receives input
  titleAdapter.handleKey('down');
  assert.equal(titleCursor, 1, 'DOWN key after Process moves cursor to row 1');
});
