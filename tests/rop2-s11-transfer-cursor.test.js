/** S11-01 — cancelling an item transfer must leave the quick inventory's
 *  cursor item index at -1, so the next QuickMenu open resets to bag slot 0.
 *
 *  Native rule:
 *   - `ItemPop_select @0x588d0` runs `GameData_initUseData @0x588e8` BEFORE the
 *     command dispatch; command 3 (전달) branches to `CharSelMenu_OnMsgOpen
 *     @0x2fef8` at 0x58990.
 *   - `GameData_initUseData @0x41fd0` calls `Cursor_setItemCursor(-1,-1)`
 *     @0x41ff8 only while `_useData[0] >= 0`; `Cursor_setItemCursor @0x30280`
 *     stores the item index at `strh r0,[cursor,#0x16]` @0x3029c (always,
 *     the -1 disarm included).
 *   - `CharSelMenu_OnMsgOpen @0x2ff00` calls `ItemPop_setUseItem @0x57284`,
 *     which writes `_useData` {type,slot} and never arms the cursor; the CLR
 *     arm @0x2ffbc-0x2ffd8 returns to `ItemMenu_OnMsgOpen(0)` @0x58b4c
 *     without clearing that tuple.
 *   - `QuickMenu_OnMsgOpen @0x70974` calls `Cursor_getCursorItemIdx @0x3052c`
 *     (`ldrsh r0,[cursor,#0x16]` @0x30540) and a -1 takes @0x70a2c: arm
 *     bag[0] through Cursor_setItemCursor and store quick slot [1] := 0.
 *
 *  The host must therefore feed the quick-menu world the cursor's OWN item
 *  cell, not `_useData[0]`, and `GameData_initUseData` must clear that cell
 *  only on its armed arm.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createRoP2QuickMenu, openRoP2QuickMenu } from '../src/ui/rop2/quickmenu.js';
import { nativeBag } from '../src/ui/rop2/itemmenu.js';
import { initUseData } from '../src/game/state.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

function extractFunctions(names) {
  const ast = parse(SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && names.includes(node.id?.name)) {
      if (found.has(node.id.name)) throw new Error(`duplicate ${node.id.name}`);
      found.set(node.id.name, SOURCE.slice(node.start, node.end));
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  for (const name of names) if (!found.has(name)) throw new Error(`missing ${name} in src/app.js`);
  return [...found.values()].join('\n');
}

function makeHost() {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  session.game.itemSlots = [0, 1]; // coin 0 at slot 0, small key 1 at slot 1
  session.game.heroChar = 0;
  const scope = {
    rop2: {
      session,
      content: {},
      roomCursorVisual: () => ({ type: session.game.cursorType }),
      roomCursorShown: () => true,
      routeCharRoster: () => [],
    },
    rop2Qm: createRoP2QuickMenu(),
    nativeBag,
    initUseData,
    rop2Host: { audio: { handle() {} } },
  };
  const code = extractFunctions(['rop2QmWorld', 'applyRoP2MenuItemEffects']);
  const factory = new Function('scope', `with (scope) {
    ${code}
    return { rop2QmWorld, applyRoP2MenuItemEffects };
  }`);
  return { session, scope, fn: factory(scope) };
}

test('guest words: the cursor item cell is independent of _useData', () => {
  assert.equal(branchTarget(0x588e8), 0x41fd0, 'ItemPop_select runs GameData_initUseData before dispatch');
  assert.equal(branchTarget(0x58990), 0x2fef8, 'command 3 (전달) branches to CharSelMenu_OnMsgOpen');
  assert.equal(branchTarget(0x41ff8), 0x30280, 'initUseData calls Cursor_setItemCursor on its armed arm');
  assert.equal(u32(0x3029c), 0xe1c301b6, 'Cursor_setItemCursor: strh r0,[r3,#0x16] (cursor item index)');
  assert.equal(branchTarget(0x2ff00), 0x57284, 'CharSelMenu_OnMsgOpen calls ItemPop_setUseItem (no cursor arm)');
  assert.equal(branchTarget(0x2ffd8), 0x58b4c, 'CLR returns to ItemMenu_OnMsgOpen without initUseData');
  assert.equal(branchTarget(0x70974), 0x3052c, 'QuickMenu_OnMsgOpen reads Cursor_getCursorItemIdx');
  assert.equal(u32(0x70980), 0x0a000029, 'cmp r0,#0x10000; beq 0x70a2c when the cursor item index is -1');
  assert.equal(branchTarget(0x70a40), 0x30280, 'the -1 arm sets the cursor to bag[0]');
  assert.equal(u32(0x70a50), 0xe5c32001, 'and stores quick slot [1] := 0');
});

test('S11-01: transfer-cancel leaves cursorItem -1 so QuickMenu reopens slot 0', () => {
  const { session, fn } = makeHost();
  session.game.useData = [1, 1, -1]; // the retained transfer tuple
  session.game.cursorType = 0;
  session.cursorItem = -1; // what GameData_initUseData left behind
  const world = fn.rop2QmWorld();
  assert.equal(world.cursor.itemType, -1, 'the world carries the CURSOR item cell, not _useData[0]');
  const qm = createRoP2QuickMenu();
  assert.equal(openRoP2QuickMenu(qm, world, 1), true);
  assert.equal(qm.cursor.itemType, 0, 'the -1 arm arms bag[0] (coin 0)');
  assert.equal(qm.q[1], 0, 'and rewinds the inventory cursor to slot 0');
});

test('S11-01: an armed cursor item is preserved (it is not _useData)', () => {
  const { session, fn } = makeHost();
  session.game.useData = [1, 1, -1];
  session.game.cursorType = 1;
  session.cursorItem = 1; // Cursor_setItemCursor left the key armed
  const world = fn.rop2QmWorld();
  assert.equal(world.cursor.itemType, 1, 'Cursor_getCursorItemIdx returns the armed key');
  const qm = createRoP2QuickMenu();
  assert.equal(openRoP2QuickMenu(qm, world, 1), true);
  assert.equal(qm.cursor.itemType, 1, 'a non -1 index takes the preserve arm @0x70984');
});

test('S11-01: GameData_initUseData clears the cursor item only on its armed arm', () => {
  const { session, fn } = makeHost();
  session.game.useData = [1, 1, -1];
  session.cursorItem = 1;
  fn.applyRoP2MenuItemEffects({ initUseData: true, type: 'enter-transfer-char', slot: 1, itemType: 1, sfx: 0 });
  assert.equal(session.cursorItem, -1, 'armed _useData -> Cursor_setItemCursor(-1,-1) @0x41ff8');
  assert.deepEqual(session.game.useData, [1, 1, -1], 'the transfer open then writes its own {type,slot} through setUseItem @0x572a8');

  const plain = makeHost();
  plain.session.game.useData = [-1, -1, -1];
  plain.session.cursorItem = 1;
  plain.fn.applyRoP2MenuItemEffects({ initUseData: true, type: 'combine-arm', sfx: 0 });
  assert.equal(plain.session.cursorItem, 1, 'an unarmed _useData skips the cursor write entirely');
});
