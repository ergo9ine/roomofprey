/** S02-V01: A queued tap suppresses the world quick-save completion frame.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - QuikSave_Render @0x465e4:
 *     0x465f0: bl SysMenu_ProcessSave @0x46514 (advances step 2 -> 1, writes
 *              save, calls MenuFrame_setPopupMsg(0, 0x0f (저장완료), 0x50))
 *     0x46600: bl GameFrame_Render @0x45850
 *     0x46648: bl MenuFrame_DrawFrame @0x62520 (draws popup frame)
 *     0x46650: bl MenuFrame_drawPopupMsg @0x62f58 (draws "저장완료" message)
 *     0x46654: bl MainFrame_isTouchState @0x5bf60 (checks touch AFTER drawing)
 *     0x46670: b QuikSave_checkTouchPoint @0x45a78
 *   - QuikSave_checkTouchPoint @0x45a78:
 *     0x45a78: mvn r0, #4 (-5 OK key)
 *     0x45a7c: b QuikSave_KeyPressed @0x45a8c
 *   - QuikSave_KeyPressed @0x45a8c:
 *     0x45aa4: cmp r2, #1 (step == 1 done)
 *     0x45ad4: b MenuFrame_keyPressPopupMsg @0x614b4
 *     0x45ad8: bl GameFrame_SetElementFunc @0x432f4
 *
 *  In the original APK, the completion frame draws the "저장완료" popup before
 *  QuikSave_checkTouchPoint processes any touch event and closes the popup for
 *  the next frame. In the port, a queued tap consumed by the completion frame
 *  previously called publishRoP2SavePopup({ closePopup: true }) immediately,
 *  wiping dataset.rop2WorldSave to 'idle' before paintRoP2WorldSavePopupHud ran,
 *  suppressing the completion frame and causing visible flicker.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { saveFlowSelect, saveFlowTick, saveFlowGate } from '../src/ui/rop2/secondary.js';
import { ROP2_SAVE_POPUP } from '../src/render/rop2/secondary.js';
import { createRoP2KeyLatch, rop2SetTouchPoint, rop2TakeTouchPoint } from '../src/ui/rop2/keylatch.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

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

const BIN = fs.readFileSync(locatePack2Elf(ROOT));
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const contentJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8'));

function extractDeclarations(src, names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(names);
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      found.set(node.id.name, src.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  walk(ast);
  for (const name of names) {
    assert.ok(found.has(name), `expected ${name} in src/app.js`);
  }
  return found;
}

const HOST_FN_NAMES = [
  'publishRoP2SavePopup',
  'rop2WorldQuikSave',
  'rop2WorldSaveAdvance',
  'rop2WorldSaveModalInput',
  'rop2SaveTouchFrameHead',
  'paintRoP2WorldSavePopupHud',
];
const HOST_DECLS = extractDeclarations(appSrc, HOST_FN_NAMES);

test('S02-V01 ELF words: QuikSave_Render draws popup before checking touch state', () => {
  const u32 = (va) => BIN.readUInt32LE(va);

  // QuikSave_Render @0x465e4
  assert.equal(u32(0x465f0), 0xebffffc7, '0x465f0: bl SysMenu_ProcessSave (@0x46514)');
  assert.equal(u32(0x46600), 0xe5d33000, '0x46600: ldrb r3, [r3]');
  assert.equal(u32(0x46648), 0xeb006fb4, '0x46648: bl MenuFrame_DrawFrame (@0x62520)');
  assert.equal(u32(0x46650), 0xeb007240, '0x46650: bl MenuFrame_drawPopupMsg (@0x62f58)');
  assert.equal(u32(0x46654), 0xeb005641, '0x46654: bl MainFrame_isTouchState (@0x5bf60)');
  assert.equal(u32(0x46670), 0xeafffd00, '0x46670: b QuikSave_checkTouchPoint (@0x45a78)');

  // QuikSave_checkTouchPoint @0x45a78: calls MainFrame_KeyPressed(-5)
  assert.equal(u32(0x45a78), 0xe92d4010, '0x45a78: push {r4, lr}');
  assert.equal(u32(0x45a7c), 0xe3e00004, '0x45a7c: mvn r0, #4 (-5 OK)');
  assert.equal(u32(0x45a80), 0xeb00576b, '0x45a80: bl MainFrame_KeyPressed (@0x5b834)');
  assert.equal(u32(0x45a88), 0xea005901, '0x45a88: b MainFrame_initTouchPoint (@0x5be94)');

  // QuikSave_KeyPressed @0x45a8c step 1 ack
  assert.equal(u32(0x45aa4), 0xe3520001, '0x45aa4: cmp r2, #1');
  assert.equal(u32(0x45ad4), 0xea006e76, '0x45ad4: b MenuFrame_keyPressPopupMsg (@0x614b4)');
  assert.equal(u32(0x45ad8), 0xebfff605, '0x45ad8: bl GameFrame_SetElementFunc (@0x432f4)');
});

function createSaveHarness() {
  const canvas = { width: 240, height: 400, dataset: {} };
  const rop2KeyLatch = createRoP2KeyLatch();
  const paintedLog = [];
  let saveWrites = 0;
  const renderer = {
    ctx: {
      canvas,
      globalAlpha: 1,
      fillStyle: '',
      save() {},
      restore() {},
      fillRect() {},
      beginPath() {},
      arc() {},
      stroke() {},
      fill() {},
      closePath() {},
    },
  };
  const sandbox = {
    canvas,
    renderer,
    rop2KeyLatch,
    rop2WorldSaveStep: 0,
    rop2WorldSavePopupFrame: false,
    rop2CollSaveStep: 0,
    saveFlowSelect,
    saveFlowTick,
    saveFlowGate,
    ROP2_SAVE_POPUP,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    paintRoP2WorldSavePopup: (_ctx, opts) => {
      paintedLog.push(opts);
      return { geom: { x: 0, y: 177, w: 240, h: 40 }, textWidth: 60 };
    },
    rop2HostArt: { font: null },
    installRoP2DefaultFrameRate: () => {},
    rop2Host: {
      saves: {
        saveRun: () => {
          saveWrites++;
          return true;
        },
      },
      audio: { handle: () => {} },
    },
    runDigest: () => ({ ok: true }),
    rop2: {
      content: contentJson,
      session: { pausePlayTime: () => {}, pollRoomTimer: () => null },
    },
    JSON,
    Number,
    String,
    Math,
  };

  vm.createContext(sandbox);
  for (const fn of HOST_DECLS.values()) {
    vm.runInContext(fn, sandbox);
  }

  const advance = () => {
    vm.runInContext('rop2WorldSaveAdvance()', sandbox);
    vm.runInContext('rop2SaveTouchFrameHead()', sandbox);
    vm.runInContext('paintRoP2WorldSavePopupHud()', sandbox);
  };

  return { canvas, rop2KeyLatch, paintedLog, sandbox, advance, writes: () => saveWrites };
}

test('S02-V01 production host: queued tap retains completion popup paint on completion frame', () => {
  const h = createSaveHarness();
  const { canvas, rop2KeyLatch, paintedLog, sandbox } = h;

  // Frame 0: Open world quicksave (step 3 pending, saving popup staged)
  vm.runInContext('rop2WorldQuikSave()', sandbox);
  assert.equal(sandbox.rop2WorldSaveStep, 3);

  // Frame 1: advance 3 -> 2 (saving popup painted)
  vm.runInContext('rop2WorldSaveAdvance()', sandbox);
  assert.equal(sandbox.rop2WorldSaveStep, 2);
  vm.runInContext('rop2SaveTouchFrameHead()', sandbox);
  vm.runInContext('paintRoP2WorldSavePopupHud()', sandbox);
  assert.equal(paintedLog.length, 1);
  assert.equal(paintedLog[0].id, 14, 'Frame 1 paints saving popup (T_SYS[14] "저장중")');

  // Player taps screen while saving frame is displayed (parked in keyLatch for completion frame)
  assert.equal(rop2SetTouchPoint(rop2KeyLatch, 120, 200), true);
  assert.ok(rop2KeyLatch.touch, 'tap queued in keyLatch');

  // Frame 2: advance 2 -> 1 (save done, "저장완료" staged)
  vm.runInContext('rop2WorldSaveAdvance()', sandbox);
  assert.equal(sandbox.rop2WorldSaveStep, 1, 'step is 1 after ProcessSave write');

  // Frame 2: touch head consumes queued tap and acks
  vm.runInContext('rop2SaveTouchFrameHead()', sandbox);
  assert.equal(sandbox.rop2WorldSaveStep, 0, 'modal input step reset to 0 (handed back to GameFrame)');
  assert.equal(canvas.dataset.rop2WorldSave, 'idle', 'live modal state closed to idle on acknowledgement frame');

  // Frame 2: paint popup HUD — completion popup MUST NOT be suppressed by the consumed tap
  vm.runInContext('paintRoP2WorldSavePopupHud()', sandbox);
  assert.equal(paintedLog.length, 2, 'completion frame painted popup');
  assert.equal(paintedLog[1].id, 15, 'completion frame paints done popup (T_SYS[15] "저장완료")');

  const paintInfo = JSON.parse(canvas.dataset.rop2WorldSavePaint);
  assert.equal(paintInfo.id, 15, 'dataset.rop2WorldSavePaint carries completed id 15');

  // Frame 3: advance drops popup to idle
  vm.runInContext('rop2WorldSaveAdvance()', sandbox);
  assert.equal(canvas.dataset.rop2WorldSave, 'idle', 'Frame 3 keeps popup at idle');
  vm.runInContext('paintRoP2WorldSavePopupHud()', sandbox);
  assert.equal(paintedLog.length, 2, 'no extra paints after popup closed');
});

test('S02-V01 / S02-REVIEW-01: touch acknowledgement followed by rapid key 0 paints saving frame for both saves', () => {
  const h = createSaveHarness();

  // Save 1, Frame 0: Open world quicksave (step 3 pending)
  vm.runInContext('rop2WorldQuikSave()', h.sandbox);
  assert.equal(h.sandbox.rop2WorldSaveStep, 3);

  // Save 1, Frame 1: advance 3 -> 2 (saving popup painted)
  h.advance();
  assert.equal(h.paintedLog.length, 1);
  assert.equal(h.paintedLog[0].id, 14, 'Save 1 Frame 1 paints saving popup (T_SYS[14])');

  // Tap queued during saving frame
  assert.equal(rop2SetTouchPoint(h.rop2KeyLatch, 120, 200), true);

  // Save 1, Frame 2: advance 2 -> 1 (write 1), touch head acks, paint renders completion popup
  h.advance();
  assert.equal(h.sandbox.rop2WorldSaveStep, 0, 'save 1 completed and acknowledged');
  assert.equal(h.canvas.dataset.rop2WorldSave, 'idle', 'live modal state is idle after acknowledgement');
  assert.equal(h.paintedLog.length, 2);
  assert.equal(h.paintedLog[1].id, 15, 'Save 1 Frame 2 paints completion popup (T_SYS[15])');
  assert.equal(h.writes(), 1);

  // A new 0 key opens save 2 before next frame (QuikSave_OnMsgOpen @0x45b08: step 3, T_SYS[14])
  vm.runInContext('rop2WorldQuikSave()', h.sandbox);
  assert.equal(h.sandbox.rop2WorldSaveStep, 3);
  const reopenedPopup = JSON.parse(h.canvas.dataset.rop2WorldSave);
  assert.equal(reopenedPopup.id, 14);

  // Save 2, Frame 3: SysMenu_ProcessSave @0x465ac steps 3 -> 2 without wiping popup
  // QuikSave_Render @0x46648/0x46650 MUST draw the saving popup (T_SYS[14])
  h.advance();
  assert.equal(h.sandbox.rop2WorldSaveStep, 2);
  assert.notEqual(h.canvas.dataset.rop2WorldSave, 'idle', 'saving popup must not be wiped out by old hold');
  const savingPopup = JSON.parse(h.canvas.dataset.rop2WorldSave);
  assert.equal(savingPopup.id, 14, 'save 2 popup is T_SYS[14]');
  assert.equal(h.paintedLog.length, 3, 'Save 2 Frame 3 paints saving popup');
  assert.equal(h.paintedLog[2].id, 14, 'Save 2 Frame 3 painted id 14');

  // Save 2, Frame 4: advance 2 -> 1 (write 2), completion popup painted
  h.advance();
  assert.equal(h.sandbox.rop2WorldSaveStep, 1);
  assert.equal(h.writes(), 2);
  assert.equal(h.paintedLog.length, 4);
  assert.equal(h.paintedLog[3].id, 15, 'Save 2 Frame 4 paints completion popup (T_SYS[15])');

  assert.deepEqual(h.paintedLog.map((p) => p.id), [14, 15, 14, 15], 'both saves paint [14, 15]');
});

test('S02-V01 / S02-REVIEW-01: ordinary key acknowledgement followed by rapid key 0 paints saving frame for both saves', () => {
  const h = createSaveHarness();

  // Save 1, Frame 0: Open world quicksave
  vm.runInContext('rop2WorldQuikSave()', h.sandbox);
  h.advance(); // Frame 1: 3 -> 2, paints 14
  h.advance(); // Frame 2: 2 -> 1, writes save 1, paints 15
  assert.equal(h.paintedLog.length, 2);
  assert.deepEqual(h.paintedLog.map((p) => p.id), [14, 15]);
  assert.equal(h.sandbox.rop2WorldSaveStep, 1);

  // User acknowledges via key (rop2WorldSaveModalInput @0x45a8c without render-tail hold)
  const swallowed = vm.runInContext('rop2WorldSaveModalInput()', h.sandbox);
  assert.equal(swallowed, true);
  assert.equal(h.sandbox.rop2WorldSaveStep, 0);
  assert.equal(h.canvas.dataset.rop2WorldSave, 'idle', 'ordinary key acknowledgement closes to idle');

  // A new 0 key opens save 2 before next frame (GameFrame_KeyProc @0x44f68 -> QuikSave_OnMsgOpen @0x45b08)
  vm.runInContext('rop2WorldQuikSave()', h.sandbox);
  assert.equal(h.sandbox.rop2WorldSaveStep, 3);

  // Save 2, Frame 3: ProcessSave steps 3 -> 2 and draws saving popup
  h.advance();
  assert.equal(h.sandbox.rop2WorldSaveStep, 2);
  assert.notEqual(h.canvas.dataset.rop2WorldSave, 'idle', 'saving popup must not be wiped out by old hold');
  assert.equal(h.paintedLog.length, 3, 'Save 2 Frame 3 paints saving popup');
  assert.equal(h.paintedLog[2].id, 14, 'Save 2 Frame 3 painted id 14');

  // Save 2, Frame 4: ProcessSave steps 2 -> 1, writes save 2, draws completion popup
  h.advance();
  assert.equal(h.sandbox.rop2WorldSaveStep, 1);
  assert.equal(h.writes(), 2);
  assert.equal(h.paintedLog.length, 4);
  assert.equal(h.paintedLog[3].id, 15, 'Save 2 Frame 4 paints completion popup');

  assert.deepEqual(h.paintedLog.map((p) => p.id), [14, 15, 14, 15], 'both saves paint [14, 15]');
});
