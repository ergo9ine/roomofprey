/** S21-01 — Acknowledging a world quick-save with a key discards any pending touch.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - QuikSave_KeyPressed @0x45a8c:
 *     0x45aa4: cmp r2, #1 (step == 1 done)
 *     0x45abc: cmp r2, #0 (mode 0 = world quicksave)
 *     0x45ad8: bl GameFrame_SetElementFunc @0x432f4
 *   - GameFrame_SetElementFunc @0x432f4:
 *     0x43378: b MainFrame_ElementPointXY @0x5bec8
 *   - MainFrame_ElementPointXY @0x5bec8:
 *     0x5becc: bl MainFrame_initTouchPoint @0x5be94
 *   - MainFrame_initTouchPoint @0x5be94:
 *     0x5beac: mvn r2, #0 (-1)
 *     0x5beb0: strh r2, [r0] (x = -1)
 *     0x5beb4: strh r2, [r1] (y = -1)
 *
 *  In the original APK, when the completed quick-save is acknowledged via a key,
 *  GameFrame_SetElementFunc calls MainFrame_initTouchPoint, resetting both touch
 *  coordinates to -1 and discarding any touch queued before the key. In the port,
 *  rop2WorldSaveModalInput previously cleared the save step and popup but left
 *  rop2KeyLatch.touch intact, leaking the touch into the following room frame.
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

test('S21-01 ELF words: QuikSave_KeyPressed mode 0 invokes GameFrame_SetElementFunc which resets touch point', () => {
  const u32 = (va) => BIN.readUInt32LE(va);

  // QuikSave_KeyPressed @0x45a8c: mode 0 calls GameFrame_SetElementFunc @0x432f4
  assert.equal(u32(0x45aa4), 0xe3520001, '0x45aa4: cmp r2, #1');
  assert.equal(u32(0x45abc), 0xe3520000, '0x45abc: cmp r2, #0');
  assert.equal(u32(0x45ad8), 0xebfff605, '0x45ad8: bl GameFrame_SetElementFunc (@0x432f4)');

  // GameFrame_SetElementFunc @0x432f4: tail branches to MainFrame_ElementPointXY @0x5bec8
  assert.equal(u32(0x43378), 0xea0062d2, '0x43378: b MainFrame_ElementPointXY (@0x5bec8)');

  // MainFrame_ElementPointXY @0x5bec8: calls MainFrame_initTouchPoint @0x5be94
  assert.equal(u32(0x5becc), 0xebfffff0, '0x5becc: bl MainFrame_initTouchPoint (@0x5be94)');

  // MainFrame_initTouchPoint @0x5be94: stores -1 (0xffff) to x and y
  assert.equal(u32(0x5beac), 0xe3e02000, '0x5beac: mvn r2, #0 (-1)');
  assert.equal(u32(0x5beb0), 0xe1c020b0, '0x5beb0: strh r2, [r0]');
  assert.equal(u32(0x5beb4), 0xe1c120b0, '0x5beb4: strh r2, [r1]');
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
      audio: { handle: () => {} },
      saves: { saveRun: () => { saveWrites += 1; return true; } },
    },
    runDigest: () => ({ chapter: 1 }),
    rop2: {
      content: contentJson,
      session: { pausePlayTime: () => {}, pauseGameTimer: () => {}, pollRoomTimer: () => null },
    },
    JSON,
    Number,
    String,
    Math,
  };
  vm.createContext(sandbox);
  for (const [name, code] of HOST_DECLS) {
    vm.runInContext(code, sandbox, { filename: `app-${name}.js` });
  }

  const advance = () => {
    vm.runInContext('rop2WorldSaveAdvance()', sandbox);
    vm.runInContext('rop2SaveTouchFrameHead()', sandbox);
    vm.runInContext('paintRoP2WorldSavePopupHud()', sandbox);
  };

  return {
    sandbox,
    canvas,
    rop2KeyLatch,
    paintedLog,
    advance,
    writes: () => saveWrites,
  };
}

test('S21-01: key acknowledgement of completed quicksave clears queued touch point', () => {
  const h = createSaveHarness();

  // Open quicksave (step 3)
  vm.runInContext('rop2WorldQuikSave()', h.sandbox);
  assert.equal(h.sandbox.rop2WorldSaveStep, 3);

  // Advance 3 -> 2 (saving frame)
  h.advance();
  assert.equal(h.sandbox.rop2WorldSaveStep, 2);

  // Advance 2 -> 1 (save done, "저장완료" completion popup shown)
  h.advance();
  assert.equal(h.sandbox.rop2WorldSaveStep, 1);

  // User touches the screen while "저장완료" is displayed
  assert.equal(rop2SetTouchPoint(h.rop2KeyLatch, 60, 100), true);
  assert.deepEqual(h.rop2KeyLatch.touch, { x: 60, y: 100 }, 'pending touch parked in keyLatch');

  // Before the next frame, user presses a mapped key, triggering rop2WorldSaveModalInput
  const swallowed = vm.runInContext('rop2WorldSaveModalInput()', h.sandbox);
  assert.equal(swallowed, true, 'key acknowledges completed quicksave modal');
  assert.equal(h.sandbox.rop2WorldSaveStep, 0, 'modal step closed to 0 (handed back to GameFrame)');

  // Native rule (QuikSave_KeyPressed -> GameFrame_SetElementFunc -> MainFrame_initTouchPoint):
  // The element handoff to GameFrame clears the touch point (-1, -1).
  // The pending touch MUST NOT survive into the subsequent room frame.
  assert.equal(h.rop2KeyLatch.touch, null, 'pending touch discarded upon key acknowledgement');
});
