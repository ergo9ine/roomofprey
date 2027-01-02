// Consolidated unit suite (1 source file): tests/unit/rop2/rop2-s08-r3-02-quit-loader-input.test.js
import { decodeRunSave, encodeRunSave, ITEM_SAVE_BYTES, RUN_SAVE_BYTES } from '../../../src/packs/rop2/domain/saves.js';
import { RoP2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { ROP2_DRAW_BACK } from '../../../src/packs/rop2/presentation/render/menu.js';
import { bootS08Host } from '../../helpers/rop2-s08-boot.js';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/**
 * Surface S08 Round 3 — S08-V02:
 *   Quit-to-main installs a loader owner (LoadFrame_setLoadWhat(5)) immediately,
 *   swallowing further key/touch input while it owns the frame, and performs the
 *   release/main-menu installation on the next scheduled Process.
 *
 * Native ARM32 (libroomofprey2.arm32):
 *   - QuitGame_KeyPressed @0x462bc: Yes at 0x46338..0x46354 sets mustRead=1
 *     (0x46344 strb r2, [r3]), releases BGM (0x46348 bl SM_ReleaseBgSnd @0x714cc),
 *     sets r0 = 5 (0x4634c mov r0, #5), and tail-calls LoadFrame_setLoadWhat(5)
 *     (0x46354 b LoadFrame_setLoadWhat @0x5b598).
 *   - LoadFrame_setLoadWhat @0x5b598: stores loadWhat = 5 (0x5b5ac) and calls
 *     LoadFrame_SetElementFunc @0x5b53c (0x5b5b8 b #0x5b53c).
 *   - LoadFrame_SetElementFunc @0x5b53c: installs MainFrame_NullKey @0x5b888 for
 *     both key press and release callbacks (0x5b578 bl MainFrame_SetElementFunc @0x5b980).
 *   - LoadFrame_Process @0x5b740: for loadWhat 5 releases GameFrame resources
 *     (0x5b740 bl GameFrame_ReleaseRes @0x44c70; 0x5b744 bl GameFrame_changeFreeRes @0x44c60),
 *     clears loadWhat = 0 (0x5b750), and branches to LoadFrame_Finalize @0x5b628 (0x5b758).
 *   - LoadFrame_Finalize @0x5b628: for loadWhat 5 calls MenuFrame_OnMsgOpen(1) @0x63bb0
 *     (0x5b6dc bl #0x63bb0), which installs the Main Menu element and its key handler
 *     MenuFrame_KeyPressed @0x63980.
 *   - MainFrame_Process @0x5bf9c: 0x5bfa4 reads MainFrame[0], 0x5bfb0 adds one,
 *     0x5bfb4 writes it (old >1000 wraps to zero at 0x5bfbc..0x5bfc8), before
 *     dispatching nBASE_Process (LoadFrame_Process) at 0x5bfd8.
 *   - GameMenu_drawBack @0x47fd4: advances wave index _iLineFrm on even MainFrame
 *     counter values and computes scanline offset by frame % 3.
 */


let liveSession = null;
const origStepMainFrame = RoP2GameSession.prototype.stepMainFrame;
RoP2GameSession.prototype.stepMainFrame = function (...args) {
  liveSession = this;
  return origStepMainFrame.apply(this, args);
};

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const branchTarget = (buf, va) => {
  let off = buf.readUInt32LE(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

test('S08-V02 native ELF words: QuitGame Yes calls LoadFrame_setLoadWhat(5); LoadFrame installs NullKey and Finalize installs MenuFrame', (t) => {
  const elfPath = locatePack2Elf(ROOT);
  if (!fs.existsSync(elfPath)) return t.skip('Pack-2 ELF not available');
  const buf = fs.readFileSync(elfPath);

  // QuitGame_KeyPressed @0x462bc Yes confirm:
  // 0x46348: bl SM_ReleaseBgSnd @0x714cc
  assert.equal(branchTarget(buf, 0x46348), 0x714cc, '0x46348: bl SM_ReleaseBgSnd');
  // 0x4634c: mov r0, #5
  assert.equal(buf.readUInt32LE(0x4634c), 0xe3a00005, '0x4634c: mov r0, #5');
  // 0x46354: b LoadFrame_setLoadWhat @0x5b598
  assert.equal(branchTarget(buf, 0x46354), 0x5b598, '0x46354: b LoadFrame_setLoadWhat');

  // LoadFrame_setLoadWhat @0x5b598 -> LoadFrame_SetElementFunc @0x5b53c
  assert.equal(branchTarget(buf, 0x5b5b8), 0x5b53c, '0x5b5b8: b LoadFrame_SetElementFunc');

  // LoadFrame_SetElementFunc @0x5b53c -> MainFrame_SetElementFunc @0x5b980
  assert.equal(branchTarget(buf, 0x5b578), 0x5b980, '0x5b578: bl MainFrame_SetElementFunc');

  // LoadFrame_Process @0x5b740 loadWhat-5 release & finalize:
  assert.equal(branchTarget(buf, 0x5b740), 0x44c70, '0x5b740: bl GameFrame_ReleaseRes');
  assert.equal(branchTarget(buf, 0x5b744), 0x44c60, '0x5b744: bl GameFrame_changeFreeRes');
  assert.equal(branchTarget(buf, 0x5b758), 0x5b628, '0x5b758: b LoadFrame_Finalize');

  // LoadFrame_Finalize @0x5b628 loadWhat-5 branch -> MenuFrame_OnMsgOpen(1) @0x63bb0
  assert.equal(branchTarget(buf, 0x5b6dc), 0x63bb0, '0x5b6dc: bl MenuFrame_OnMsgOpen');

  // MainFrame_Process @0x5bf9c: increments MainFrame[0] and wraps >1000 to 0 before dispatching nBASE_Process
  assert.equal(buf.readUInt32LE(0x5bfac), 0xe3530ffa, '0x5bfac: cmp r3, #0x3e8 (1000)');
  assert.equal(buf.readUInt32LE(0x5bfb0), 0xe2833001, '0x5bfb0: add r3, r3, #1');
  assert.equal(buf.readUInt32LE(0x5bfc4), 0xe3a03000, '0x5bfc4: mov r3, #0 (wrap to 0)');
  assert.equal(buf.readUInt32LE(0x5bfd8), 0xe593f000, '0x5bfd8: ldr pc, [r3] (dispatch nBASE_Process)');
});

test('S08-V02: QuitGame Yes installs loader input barrier; keys/touches before scheduled Process are swallowed, then main menu mounts', { timeout: 120000 }, async () => {
  const host = await bootS08Host();
  const { dataset, key, tap, pump, titlePaint } = host;

  const seedVisitedRoom2 = () => {
    const rec = decodeRunSave(new Uint8Array(RUN_SAVE_BYTES));
    rec.mapId = 2;
    rec.eventBytes = new Uint8Array(rec.eventBytes.length).fill(0xff);
    const hex = Array.from(encodeRunSave(rec), (b) => b.toString(16).padStart(2, '0')).join('');
    host.store.set('roomofprey2.save.at', JSON.stringify({
      format: 'roomofprey2-native-save-v1',
      savedAtMs: 1,
      at: hex,
      ia: '00'.repeat(ITEM_SAVE_BYTES),
    }));
  };

  seedVisitedRoom2();
  await host.toTitleMenu();
  await host.openStartMenu();
  await host.subMenuTo('start', 1);
  key('Enter');
  await pump(1);
  key('Enter'); // confirm Continue
  await host.waitFor((d) => d.rop2State === 'idle', 'continue room 2 idle');
  await pump(1);

  // Open GameMenu
  key('Escape');
  await host.waitFor((d) => d.rop2Menu === 'open', 'in-game GameMenu open');
  key('ArrowLeft'); // overview -> tab 5 (SYS)
  await pump(1);
  key('Enter'); // install SYS leaf
  await pump(1);
  key('ArrowDown');
  key('ArrowDown');
  key('ArrowDown'); // row 3 = quit
  await pump(1);
  key('Enter'); // QuitGame Yes/No confirm (default 아니오)
  await pump(1);
  key('ArrowRight'); // toggle -> 예
  await pump(1);

  // Confirm Yes (quitToMenu): installs loader 5 owner
  const frameBeforeQuit = liveSession.gameFrameCount;
  key('Enter');
  assert.equal(dataset().rop2State, 'title');
  assert.equal(dataset().rop2MenuLoadWhat, '5');
  assert.equal(liveSession.gameFrameCount, frameBeforeQuit, 'quit confirmation does not step MainFrame before scheduled callback');

  // Input arriving BEFORE scheduled Process (LoadFrame_Process @0x5b740):
  // 1. A second OK press must be swallowed by MainFrame_NullKey (not delivered to title.handleKey):
  key('Enter');
  assert.equal(dataset().rop2SoftkeyTap, 'key:OK:none', 'second OK before scheduled Process is swallowed by loader owner');
  assert.notEqual(dataset().rop2TitlePhase, 'start', 'start menu must not activate before scheduled Process');
  assert.notEqual(titlePaint()?.kind, 'rop2-start-menu', 'title must not paint start menu before scheduled Process');

  // 2. A touch tap must also be swallowed by MainFrame_NullPoint:
  tap(120, 200);
  assert.match(dataset().rop2SoftkeyTap ?? '', /:consume-no-owner$/, 'touch before scheduled Process is swallowed by loader owner');
  assert.equal(liveSession.gameFrameCount, frameBeforeQuit, 'inputs during loader do not step MainFrame');

  // Scheduled timerCB (Process + Render): LoadFrame_Process(5) releases resources,
  // MainFrame_Process @0x5bf9c counts MainFrame[0] once (with >1000 wrap), and mounts main menu
  await pump(1);
  const expectedLoaderFrame = frameBeforeQuit > 1000 ? 0 : frameBeforeQuit + 1;
  assert.equal(liveSession.gameFrameCount, expectedLoaderFrame, 'quit loader timer callback advances MainFrame[0] exactly once (MainFrame_Process @0x5bf9c)');
  assert.equal(dataset().rop2TitlePhase, 'menu', 'scheduled Process installs MenuFrame in menu phase');
  assert.equal(titlePaint()?.kind, 'rop2-main-menu', 'first post-quit painted screen is main menu (MenuFrame_Render @0x63e24)');

  // Input arriving AFTER scheduled Process: main menu receives input
  key('Enter');
  assert.equal(dataset().rop2SoftkeyTap, 'key:OK:activate-start-menu', 'OK on installed main menu activates start menu');
  await pump(1);
  assert.equal(titlePaint()?.kind, 'rop2-start-menu', 'start menu now paints on scheduled render');
  const startPaint = titlePaint();
  assert.ok(startPaint?.backdrop, 'start menu paints backdrop (GameMenu_drawBack @0x47fd4)');
  const expectedStartFrame = expectedLoaderFrame > 1000 ? 0 : expectedLoaderFrame + 1;
  assert.equal(liveSession.gameFrameCount, expectedStartFrame, 'start-menu frame advances MainFrame counter');
  assert.equal(ROP2_DRAW_BACK.frame, expectedStartFrame, 'shared drawBack clock matches post-quit frame counter');
  assert.equal(startPaint.backdrop.lineFrm, ROP2_DRAW_BACK.lineFrm, 'painted backdrop wave lineFrm matches drawBack state');
  const wave = startPaint.backdrop.audit?.wave;
  assert.ok(wave, 'start menu backdrop contains backdrop wave');
  assert.deepEqual(wave.ys, [109, 283, 285], 'painted wave y coordinates match native frame phase');
});
