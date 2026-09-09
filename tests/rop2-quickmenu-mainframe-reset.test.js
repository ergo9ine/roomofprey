/** S21-22 — opening/initializing the quick menu resets the shared MainFrame
 *  counter that room animations read.
 *
 * NATIVE QuickMenu_initFrame @0x6ee78 calls MainFrame_InitFrame @0x5bf88,
 * whose 0x5bf94 `str r3,[r0]` stores zero in the shared MainFrame[0].
 * QuickMenu_setState @0x6eea4 calls it whenever mode != 0 (0x6eed4), and
 * QuickMenu_OnMsgOpen @0x709e0 opens with setState(mode,1).
 * Objects_drawObject @0x6d97c-0x6d9a8 reads that same word through
 * MainFrame_Get and tests bit 0 to advance kind-1 room overlay cells; the
 * native QuickMenu_Render @0x70c50 draws Map_drawMap before its panels.
 *
 * The test drives the production quick-menu element (openRoP2QuickMenu /
 * rop2QuickMenuKey) and the extracted host functions rop2OpenQuickMenu /
 * rop2QmAfter from src/app.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'acorn';
import { createRoP2QuickMenu, openRoP2QuickMenu, rop2QuickMenuKey, rop2QuickMenuRender } from '../src/ui/rop2/quickmenu.js';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function extractFunctions(names) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && names.includes(node.id?.name)) {
      if (found.has(node.id.name)) throw new Error(`duplicate ${node.id.name}`);
      found.set(node.id.name, source.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  for (const name of names) if (!found.has(name)) throw new Error(`missing ${name} in src/app.js`);
  return [...found.values()].join('\n');
}

function makeEnv(frameCount, bag = new Array(12).fill(-1)) {
  const published = [];
  const scope = {
    rop2: { session: { gameFrameCount: frameCount } },
    rop2Qm: createRoP2QuickMenu(),
    rop2QmDraws: [],
    rop2MenuArt: { banks: {} },
    rop2FirstDrawPending: false,
    rop2Host: { audio: { handle() {} } },
    openRoP2QuickMenu,
    rop2QuickMenuKey,
    rop2QuickMenuRender,
    rop2QmWorld: () => ({
      bag,
      roster: [],
      cursor: { type: 0, mot: 0, itemType: -1, slot: -1, shown: 1 },
      useData: [-1, -1, 0],
      hero: 0,
      content: { items: [], mixes: [], disasm: [], countAll: () => 0 },
    }),
    rop2QmPublish: (extra) => { published.push(extra); },
    installRoP2MenuFrameRate: () => {},
    rop2QmSync: () => {},
    rop2RepaintAfterTap: () => Promise.resolve(),
  };
  const code = extractFunctions(['rop2ResetMainFrame', 'rop2OpenQuickMenu', 'rop2QmAfter']);
  const factory = new Function('scope', `with (scope) {
    ${code}
    return { rop2OpenQuickMenu, rop2QmAfter, rop2ResetMainFrame };
  }`);
  return { scope, published, fn: factory(scope) };
}

test('S21-22 quick-menu open resets the shared MainFrame word', () => {
  const env = makeEnv(3);
  assert.equal(env.fn.rop2OpenQuickMenu(), 'quickmenu:open');
  assert.equal(env.scope.rop2Qm.open, true);
  assert.equal(env.scope.rop2.session.gameFrameCount, 0, 'QuickMenu_initFrame -> MainFrame_InitFrame @0x5bf94 stores 0');
});

test('S21-22 a quick-menu re-init (MainKey OK) resets the shared MainFrame word too', () => {
  const bag = new Array(12).fill(-1);
  bag[0] = 5; // one item so the inventory row can return to the command row
  const env = makeEnv(9, bag);
  assert.equal(env.fn.rop2OpenQuickMenu(), 'quickmenu:open');
  assert.equal(env.scope.rop2Qm.q[5], 1, 'QuickMenu_OnMsgOpen(1) opens the bag row');
  assert.equal(rop2QuickMenuKey(env.scope.rop2Qm, -1).mainFrameInit, false, 'UP only changes state (setState mode 0 resets nothing)');
  assert.equal(env.scope.rop2Qm.q[5], 0, 'the command row owns the screen');
  env.scope.rop2.session.gameFrameCount = 7; // other owners advanced the shared word
  const out = rop2QuickMenuKey(env.scope.rop2Qm, -5); // OK @0x708e0 -> initFrame
  assert.equal(out.mainFrameInit, true, 'QuickMenu_MainKey isOkKey calls initFrame @0x708e0');
  env.fn.rop2QmAfter(out, 'key');
  assert.equal(env.scope.rop2.session.gameFrameCount, 0);
});
