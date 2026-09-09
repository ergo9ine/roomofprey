/** S11-04 — the in-game inventory title animation restarts at frame 0 when a
 *  run's game resources are (re)loaded after quitting to the main menu.
 *
 *  Native: quitting runs LoadFrame load-what 5 (`bl GameFrame_ReleaseRes
 *  @0x44c70` at 0x5b740), which releases `_cSprGMenu` through
 *  GameMenu_ReleaseRes. Starting/continuing runs load-what 3 (`bl
 *  GameFrame_changeLoadRes @0x44c2c` at 0x5b7e0) -> GameMenu_LoadRes
 *  @0x4a17c -> SP_loadSpResS @0x72a34 -> SP_loadSprite @0x72440, whose
 *  0x72a18-0x72a20 stores zero to sprite+0x38 (the GM_T frame byte at
 *  _cSprGMenu+0x40). `GameMenu_drawSubMenuTitle @0x46e28` draws that frame and
 *  stores return+1, so the reloaded game's first inventory frame is 0.
 *
 *  The port's controller carries `anim` across quit/new-run; this test drives
 *  the production controller and the production startRoP2Run host function.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

function sourceOf(name) {
  const ast = parse(SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = SOURCE.slice(node.start, node.end);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  if (!found) throw new Error(`${name} not found in src/app.js`);
  return found;
}

test('guest words: load-what 5 releases and load-what 3 reloads SPR_GM_T from frame 0', () => {
  assert.equal(branchTarget(0x5b740), 0x44c70, 'LoadFrame load-what 5 -> GameFrame_ReleaseRes');
  assert.equal(branchTarget(0x5b7e0), 0x44c2c, 'LoadFrame load-what 3 -> GameFrame_changeLoadRes');
  assert.equal(branchTarget(0x4a1dc), 0x72a34, 'GameMenu_LoadRes -> SP_loadSpResS');
  assert.equal(u32(0x72a18), 0xe59d0028, 'SP_loadSprite reads the sprite argument');
  assert.equal(u32(0x72a20), 0xe5c03038, 'and stores frame byte 0 at sprite+0x38');
});

test('S11-04: the controller keeps anim across open/close but resetAnim clears it', () => {
  const menu = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }) });
  menu.open(0);
  for (let i = 0; i < 6; i += 1) menu.stepAnim();
  assert.equal(menu.snapshot().anim, 6, 'six scheduled renders advance the GM_T cell');
  menu.close();
  menu.open(0);
  assert.equal(menu.snapshot().anim, 6, 'ordinary close/open inside one run preserves the native sprite frame');
  menu.resetAnim();
  assert.equal(menu.snapshot().anim, 0, 'the game-resource reload restarts at frame 0');
});

test('S11-04: startRoP2Run resets the inventory title animation at the load boundary', async () => {
  const menu = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }) });
  menu.open(0);
  for (let i = 0; i < 6; i += 1) menu.stepAnim();
  assert.equal(menu.snapshot().anim, 6);
  const scope = {
    rop2GameStarted: false,
    rop2StartInFlight: false,
    rop2Menu: menu,
    rop2: { session: { profile: {} } },
    rop2Host: {
      audio: { handle() {} },
      title: { unmount() {} },
      saves: { beginNewGame() {} },
    },
    rop2ReleaseRunInterpreter() {},
    installRoP2DefaultFrameRate() {},
    beginRoP2Opening: async () => {},
  };
  const run = new Function('scope', `with (scope) {
    ${sourceOf('startRoP2Run')}
    return startRoP2Run;
  }`)(scope);
  await run('new');
  assert.equal(menu.snapshot().anim, 0, 'the new run starts its GM_T subtitle at frame 0');
  assert.equal(scope.rop2GameStarted, true, 'the production start path ran');
});
