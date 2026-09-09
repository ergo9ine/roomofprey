/** S21-06 — World quick-save painter transfers its white HFont pen to subsequent owners.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - QuikSave_Render @0x465e4:
 *     0x4664c: mvn r0, #0xff000000 (0x00ffffff)
 *     0x46650: bl MenuFrame_drawPopupOnlyMsg @0x62f58
 *   - MenuFrame_drawPopupOnlyMsg @0x62f58:
 *     0x62f64: bl HF_SetColor @0x52c50 (unconditionally sets process-wide pen white)
 *   - NetMenu_drawBox @0x6abb8:
 *     0x6ac4c: draws body text with inherited HF pen without setting body colour
 *
 *  In the original APK, QuikSave_Render unconditionally sets HF_SetColor to white
 *  via MenuFrame_drawPopupOnlyMsg. In the port, paintRoP2WorldSavePopupHud previously
 *  drew the popup locally without updating the shared rop2HfPen.color, leaving
 *  it grey (#4c4c4c) after an Options frame.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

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
  walk(ast);
  for (const name of names) {
    assert.ok(found.has(name), `expected ${name} in src/app.js`);
  }
  return found;
}

const HOST_FN_NAMES = [
  'publishRoP2SavePopup',
  'paintRoP2WorldSavePopupHud',
];
const HOST_DECLS = extractDeclarations(appSrc, HOST_FN_NAMES);

test('S21-06 ELF words: QuikSave_Render supplies 0x00ffffff to MenuFrame_drawPopupOnlyMsg calling HF_SetColor', () => {
  const u32 = (va) => BIN.readUInt32LE(va);

  // QuikSave_Render @0x465e4: supplies white (0x00ffffff) and calls MenuFrame_drawPopupOnlyMsg @0x62f58
  assert.equal(u32(0x4664c), 0xe3e004ff, '0x4664c: mvn r0, #0xff000000 (0x00ffffff)');
  assert.equal(u32(0x46650), 0xeb007240, '0x46650: bl MenuFrame_drawPopupOnlyMsg (@0x62f58)');

  // MenuFrame_drawPopupOnlyMsg @0x62f58: calls HF_SetColor @0x52c50
  assert.equal(u32(0x62f64), 0xebffbf39, '0x62f64: bl HF_SetColor (@0x52c50)');
});

test('S21-06: world quick-save popup paint updates shared rop2HfPen to white', () => {
  const canvas = { width: 240, height: 400, dataset: {} };
  const rop2HfPen = { color: '#4c4c4c' }; // Previously painted grey Options frame
  const paintedLog = [];
  const renderer = {
    ctx: {
      canvas,
      fillRect() {},
    },
  };
  const sandbox = {
    canvas,
    renderer,
    rop2HfPen,
    paintRoP2WorldSavePopup: (_ctx, opts) => {
      paintedLog.push(opts);
      return { geom: { x: 0, y: 177, w: 240, h: 40 }, textWidth: 60 };
    },
    rop2HostArt: { font: null },
    JSON,
    Number,
    String,
  };
  vm.createContext(sandbox);
  for (const fn of HOST_DECLS.values()) {
    vm.runInContext(fn, sandbox);
  }

  // Publish completed quicksave popup
  canvas.dataset.rop2WorldSave = JSON.stringify({
    step: 1,
    bank: 't/T_SYS',
    id: 15,
    text: '저장완료',
    dismiss: true,
  });

  // Paint popup HUD
  vm.runInContext('paintRoP2WorldSavePopupHud()', sandbox);
  assert.equal(paintedLog.length, 1, 'popup painted');

  // ORIGINAL-BUG P2-S21-R4-06: QuikSave_Render leaves process-wide HFont pen white (#ffffff).
  assert.equal(sandbox.rop2HfPen.color, '#ffffff', 'shared rop2HfPen updated to #ffffff by quicksave popup paint');
});
