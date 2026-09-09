/** S21-04 (round 3) — the QuickMenu activation callback renders its opening
 *  (counter 0) panel.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - GameFrame_KeyProc '3' @0x44fbc runs TimerPause(1) then
 *     QuickMenu_OnMsgOpen(1) @0x7090c inside GameFrame_Process.
 *   - QuickMenu_OnMsgOpen @0x709d8-@0x709e0 calls QuickMenu_setState(mode,1)
 *     @0x6eea4 -> QuickMenu_initFrame @0x6ee78: MainFrame_InitFrame @0x5bf88
 *     stores 0 into MainFrame[0] (@0x5bf94) and q[4] := 1 (@0x6ee94). The
 *     element is installed at @0x70a1c (MainFrame_ElementAt @0x5b980).
 *   - The SAME timerCB @0x68c60 then runs MainFrame_Render @0x5b80c ->
 *     QuickMenu_Render @0x70bfc. Its fade arm reads MainFrame[0] @0x70ce0,
 *     computes u8(frame*30+40) @0x70ce4-@0x70cf4 and draws the backing with
 *     that alpha (drawMainBack @0x7040c, e.g. @0x70eec): counter 0 -> 40.
 *     MainFrame_Process increments the counter only on the NEXT callback, so
 *     the following panels are 70 (counter 1), 100 (counter 2), then the
 *     steady 0x5a = 90 once q[4] clears at @0x70d2c.
 *
 *  The port runs these from src/app.js rop2OpenQuickMenu (the real activation
 *  path) and src/ui/rop2/quickmenu.js (the real element renderer).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import {
  createRoP2QuickMenu,
  openRoP2QuickMenu,
  rop2QuickMenuKey,
  rop2QuickMenuTap,
  rop2QuickMenuFrame,
} from '../src/ui/rop2/quickmenu.js';
import * as quickMenuModule from '../src/ui/rop2/quickmenu.js';
import { paintRoP2QuickMenu } from '../src/render/rop2/quickmenu.js';
import { describeRoP2AcquisitionDraw, paintRoP2Acquisition } from '../src/render/rop2/acquisition.js';
import { nativeBag } from '../src/ui/rop2/itemmenu.js';
import { roP2Text } from '../src/render/rop2/menu.js';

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
  ast.body.forEach(walk);
  for (const name of names) {
    if (!found.has(name)) throw new Error(`missing function ${name} in src/app.js`);
  }
  return found;
}

const FN_NAMES = [
  'rop2ResetMainFrame',
  'rop2QmWorld',
  'rop2QmSync',
  'rop2QmPublish',
  'rop2OpenQuickMenu',
  'rop2QmAfter',
  'rop2QmTick',
  'paintRoP2QuickMenuPanel',
];
const DECLS = extractDeclarations(appSrc, FN_NAMES);

function makeFakeContext(canvas) {
  return {
    canvas,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    globalAlpha: 1,
    lineWidth: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'top',
    imageSmoothingEnabled: false,
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    clip() {},
    translate() {},
    scale() {},
    rotate() {},
    arc() {},
    fill() {},
    fillRect() {},
    strokeRect() {},
    drawImage() {},
    fillText() {},
    putImageData() {},
    getImageData(_x, _y, w, h) {
      const width = Math.max(1, w | 0);
      const height = Math.max(1, h | 0);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
    createImageData(w, h) {
      const width = Math.max(1, w | 0);
      const height = Math.max(1, h | 0);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
  };
}

function createQuickMenuHarness() {
  const canvas = { width: 240, height: 400, dataset: {} };
  const renderer = { ctx: makeFakeContext(canvas) };
  const rop2Qm = createRoP2QuickMenu();
  const session = {
    mapId: 126,
    effects: [],
    gameFrameCount: 0,
    game: {
      itemSlots: [],
      useData: [-1, -1],
      useDataChar: 0,
      heroChar: 0,
      cursorType: 0,
      itemSlotsRaw: [],
    },
    cursorItem: -1,
  };
  const rop2 = {
    session,
    content: { textBanks: {}, itemById: new Map(), charById: new Map() },
    setRoomCursorType: () => {},
    roomCursorVisual: () => ({ type: 0, motion: 0 }),
    routeCharRoster: () => [],
    noteGameFrameSetElement: () => {},
  };
  const sandbox = {
    Math,
    Number,
    String,
    JSON,
    Promise,
    Error,
    canvas,
    renderer,
    rop2,
    rop2Qm,
    rop2QmDraws: [],
    rop2MenuArt: { banks: {}, font: {} },
    rop2WorldNav: null,
    rop2FirstDrawPending: false,
    rop2Host: { audio: { handle: () => {} } },
    rop2Menu: { isOpen: () => false },
    rop2Mini: null,
    rop2WorldSaveStep: 0,
    rop2GameStarted: true,
    ensureRoP2MenuArt: async () => ({ banks: {}, font: {} }),
    installRoP2DefaultFrameRate: () => 50,
    rop2RepaintAfterTap: () => Promise.resolve(session.snapshot ?? null),
    createRoP2QuickMenu,
    openRoP2QuickMenu,
    rop2QuickMenuKey,
    rop2QuickMenuTap,
    rop2QuickMenuFrame,
    rop2QuickMenuRender: quickMenuModule.rop2QuickMenuRender,
    paintRoP2QuickMenu,
    describeRoP2AcquisitionDraw,
    paintRoP2Acquisition,
    nativeBag,
    roP2Text,
  };
  vm.createContext(sandbox);
  vm.runInContext(FN_NAMES.map((n) => DECLS.get(n)).join('\n\n'), sandbox);
  const alphas = () => (Array.isArray(sandbox.rop2QmDraws) ? sandbox.rop2QmDraws : [])
    .filter((d) => d[0] === 'arect')
    .map((d) => d[5]);
  return {
    sandbox,
    canvas,
    rop2Qm,
    session,
    qmDraws: () => sandbox.rop2QmDraws,
    alphas,
    open: () => sandbox.rop2OpenQuickMenu(),
    tick: () => sandbox.rop2QmTick(),
    paint: () => sandbox.paintRoP2QuickMenuPanel(),
  };
}

test('S21-04 ELF words: initFrame zeroes MainFrame and the render reads frame*30+40', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // QuickMenu_initFrame @0x6ee78 -> MainFrame_InitFrame @0x5bf88
  assert.equal(u32(0x6ee80), 0xebffb440, '0x6ee80: bl MainFrame_InitFrame (@0x5bf88)');
  assert.equal(u32(0x6ee94), 0xe5c32004, '0x6ee94: strb r2, [r3, #4] (q[4] := 1)');
  assert.equal(u32(0x5bf94), 0xe5803000, '0x5bf94: str r3, [r0] (MainFrame[0] := 0)');
  // QuickMenu_OnMsgOpen @0x7090c: setState(mode,1) then install
  assert.equal(u32(0x709dc), 0xe3a01001, '0x709dc: mov r1, #1');
  assert.equal(u32(0x709e0), 0xebfff92f, '0x709e0: bl QuickMenu_setState (@0x6eea4)');
  assert.equal(u32(0x70a1c), 0xebffabd7, '0x70a1c: bl MainFrame_ElementAt (@0x5b980)');
  // QuickMenu_Render @0x70bfc fade arm
  assert.equal(u32(0x70cdc), 0xebfef64e, '0x70cdc: bl MainFrame_Get (@0x2e61c)');
  assert.equal(u32(0x70ce0), 0xe5903000, '0x70ce0: ldr r3, [r0] (MainFrame[0])');
  assert.equal(u32(0x70ce4), 0xe3a0601e, '0x70ce4: mov r6, #0x1e (30)');
  assert.equal(u32(0x70ce8), 0xe0060693, '0x70ce8: mul r6, r3, r6');
  assert.equal(u32(0x70cf0), 0xe2866028, '0x70cf0: add r6, r6, #0x28 (40)');
});

test('S21-04: the activation callback paints QuickMenu at MainFrame counter 0, alpha 40', () => {
  const h = createQuickMenuHarness();
  assert.equal(h.open(), 'quickmenu:open');
  assert.equal(h.session.gameFrameCount, 0, 'QuickMenu_initFrame left MainFrame[0] === 0');
  assert.equal(h.rop2Qm.frame, 0, 'the element renderer is at counter 0');
  const draws = h.qmDraws();
  assert.ok(Array.isArray(draws) && draws.length > 0,
    'the activation callback has the counter-0 draw plan (QuickMenu_Render @0x70bfc in the same callback)');
  const alphas = h.alphas();
  assert.ok(alphas.length > 0, 'the panel backing fills are planned');
  assert.ok(alphas.every((a) => a === 40), `counter 0 draws alpha 40, saw ${JSON.stringify([...new Set(alphas)])}`);

  // The real painter consumes that plan on the activation callback.
  h.paint();
  const paint = JSON.parse(h.canvas.dataset.rop2QuickMenuPaint);
  assert.equal(paint.draws, draws.length, 'paintRoP2QuickMenuPanel painted the activation plan');
  assert.ok(paint.fills > 0, 'the panel backing reached the canvas');

  // The NEXT callback's MainFrame_Process reaches counter 1 -> alpha 70.
  h.tick();
  assert.equal(h.rop2Qm.frame, 1);
  assert.ok(h.alphas().every((a) => a === 70), 'counter 1 draws alpha 70');
  h.tick();
  assert.equal(h.rop2Qm.frame, 2);
  assert.ok(h.alphas().every((a) => a === 100), 'counter 2 draws alpha 100');
  h.tick();
  assert.equal(h.rop2Qm.frame, 3);
  assert.ok(h.alphas().every((a) => a === 90), 'the fade latch clears after counter 1 -> steady alpha 90');
});
