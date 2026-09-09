/** [P3-S21-03] ONE MainFrame word for the VM and the QuickMenu page.
 *
 *  Native: MainFrame_Get() returns the single cell MainFrame_Process
 *  @0x6e4d8 increments (and wraps past 1000) every timer frame;
 *  MainFrame_InitFrame @0x6e4c4 zeroes that SAME cell (@0x6e4c8 bl Get,
 *  @0x6e4cc-@0x6e4d0 str 0). QuickMenu_initFrame @0x87e64 calls it on a full
 *  bag open (@0x87e6c), Item_processItemMerge's success tail calls it at
 *  @0x69fd0, and the bag's QuickMenu_Render @0x89b6c reads the same word for
 *  its three-frame slide-in (@0x89d2c). Map_drawBgi's scroll gate
 *  @0x72fdc-@0x72fe8 / @0x73278-@0x73284 reads bit 0 of the same cell.
 *
 *  The test drives the production app slice `rop3QuickMenuSlice` (extracted
 *  verbatim from src/app.js) and the production quickmenu model over a real
 *  RoP3GameSession, so the 17 -> 0 -> 2 native counter trace is reproduced.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { rop3QmOpen, rop3QmSetState } from '../src/render/rop3/quickmenu.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const source = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const found = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && ['rop3QuickMenuSlice', 'rop3QmMergeDisasmSuc'].includes(node.id?.name)) {
    found.set(node.id.name, source.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
})(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
for (const name of ['rop3QuickMenuSlice', 'rop3QmMergeDisasmSuc']) {
  assert.ok(found.has(name), `src/app.js carries the production function ${name}`);
}

function session() {
  return new RoP3GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
}

function freshQ(bag = [-1, -1, -1, -1]) {
  return {
    bag: Array.from({ length: 16 }, (_, i) => (Number.isInteger(bag[i]) ? bag[i] : -1)),
    state: 1, sel: 0, cur0: 0, count4: 0, held6: 0, init8: 0, anim: 0, disasm: -1,
    mergeItem: -1, partner: -1, menuCur: 0, chars: 0, passCur: 0, frame: 0, loop: 0,
    cursorItem: -1, cm: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], roster: [],
  };
}

test('native wiring: app.js routes the full bag open and merge through the VM MainFrame cell', () => {
  assert.match(source, /mainFrameReset: \(\) => rop3\.session\.mainFrameReset\(\)/,
    'rop3QmCtx hands QuickMenu_initFrame the one MainFrame_InitFrame cell');
  assert.match(source, /q\.frame = rop3\.session\.mainFrameProcess\(\);/,
    'the bag page reads the global MainFrame_Process word, never a local counter');
  assert.ok(!/q\.frame \+= 1/.test(source), 'the bag-local counter increment is gone');
  assert.match(source, /if \(resetFrame\) \{[\s\S]{0,500}?rop3\.session\.mainFrameReset\(\);/,
    'Item_processItemMerge @0x69fd0 resets the same cell');
});

test('full bag open: MainFrame_InitFrame zeroes the VM word (17 -> 0), two bag frames advance it to 1', async () => {
  const s = session();
  s._mainFrameCount = 17;
  const q = freshQ([3, 7]);
  // Production model + host callback shape (rop3QmCtx in app.js).
  rop3QmOpen(q, 1, 1, { disasmOf: () => -1, mainFrameReset: () => s.mainFrameReset() });
  assert.equal(s._mainFrameCount, 0, 'QuickMenu_initFrame @0x87e6c -> MainFrame_InitFrame @0x6e4c4');
  assert.equal(q.frame, 0, 'the slide-in starts at 0');

  const dataset = {};
  const painted = [];
  const ctx = {
    rop3Shell: { leaf: { kind: 'item', qm: q, qmSnapshot: {} } },
    rop3QmBusy: false,
    rop3: {
      session: s,
      paintQuickMenu: async (args) => { painted.push(args); return { audit: null, calls: [] }; },
    },
    canvas: { dataset },
    rop3ShellText: () => '',
    rop3ShellCatalog: () => null,
    getRoP3ItemName: 0, getRoP3ItemDsc: 0, getCharName: 0, getCharJob: 0,
    rop3Content: null, rop3SelectFrameNo: 0, rop3QmExec: () => 'none',
    rop3PmFrame: 0,
  };
  vm.runInContext(`${found.get('rop3QuickMenuSlice')}\nglobalThis.sliceQuickMenu = rop3QuickMenuSlice;`,
    vm.createContext(ctx), { timeout: 10000 });
  const settle = () => new Promise((done) => setTimeout(done, 0));
  ctx.sliceQuickMenu(); await settle();
  ctx.sliceQuickMenu(); await settle();

  assert.equal(painted.length, 2, 'two QuickMenu_Render frames ran');
  assert.equal(q.frame, 1, 'the bag page reads 1 after second paint (first paint 0, second paint 1)');
  assert.equal(s._mainFrameCount, 1, 'native CPU trace resets to 0 on first paint, advances to 1 on second');
});

test('merge success resets MainFrame (Item_processItemMerge @0x69fd0); disasm success does not (0x69e3c has no initFrame)', () => {
  const s = session();
  const q = freshQ([1, 2]);
  const ctx = { rop3: { session: s }, rop3Shell: { leaf: { kind: 'item', cursor: 0 } }, rop3ItemEventOccur: false, canvas: { dataset: {} } };
  vm.runInContext(`${found.get('rop3QmMergeDisasmSuc')}\nglobalThis.mergeSuc = rop3QmMergeDisasmSuc;`,
    vm.createContext(ctx), { timeout: 10000 });
  s._mainFrameCount = 23; q.frame = 9; q.init8 = 0;
  ctx.mergeSuc(q, 0, { resetFrame: true });
  assert.equal(s._mainFrameCount, 0, 'merge: MainFrame_InitFrame');
  assert.equal(q.frame, 0);
  assert.equal(q.init8, 1, 'QuickMenu_initFrame @0x87e80 re-arms the latch');
  s._mainFrameCount = 23; q.frame = 9;
  ctx.mergeSuc(q, 0);
  assert.equal(s._mainFrameCount, 23, 'disasm: no initFrame on the success path');
  assert.equal(q.frame, 9);
});

test('MainFrame_Process wraps past 1000 on the shared cell', () => {
  const s = session();
  s._mainFrameCount = 1000;
  assert.equal(s.mainFrameProcess(), 1001);
  assert.equal(s.mainFrameProcess(), 0, 'cmp #0x3e8; ble @0x6e4e8-@0x6e504');
  assert.equal(s.mainFrameProcess(), 1);
});
