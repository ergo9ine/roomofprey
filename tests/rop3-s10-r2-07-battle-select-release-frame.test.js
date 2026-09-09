/** S10-07: Battle-choice portraits and decoration disappear before the native release frame.
 *
 * Native ELF libroomofprey3.arm32:
 *  - EventMgr_Render @0x4bfe4: 0x4c174-0x4c180 tests [em+0x75] and branches to 0x4c368
 *    (bl drawBattleSelect @0x4949c). It does not call drawSelect first.
 *  - EventMgr_drawBattleSelect @0x4949c: paints character portraits and battle gradation,
 *    then tail-calls drawSelect @0x491e0 (0x49624 b 0x491e0).
 *  - EventMgr_drawSelect @0x491e0: on closePhase === 8 (0x491f8-0x49200), branches to 0x49450
 *    closeEvtPopup, then 0x49454-0x49468 clears [em+0x75].
 *  - Observable behavior: on closePhase 8, drawBattleSelect still paints both character portraits
 *    and battle gradation before drawSelect frees the popup and clears +0x75.
 *    The portraits disappear on the following frame (the script resume frame).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { createRoP3FaceState } from '../src/render/rop3/faces.js';
import { rop3BattleState } from '../src/render/rop3/battle.js';
import { ROP3_PACK } from '../src/game/registry.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const A3 = path.join(ROOT, 'public', 'assets3');

test('guest words: Render calls drawBattleSelect which tail-calls drawSelect, clearing +0x75 on phase 8', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x4c178, 0xe5d33075, 'Render: ldrb r3, [r3, #0x75]'],
    [0x4c17c, 0xe3530000, 'Render: cmp r3, #0'],
    [0x4c180, 0x1a000078, 'Render: bne 0x4c368 (drawBattleSelect arm)'],
    [0x4c368, 0xebfff44b, 'Render: bl 0x4949c <EventMgr_drawBattleSelect>'],
    [0x49624, 0xeafffeed, 'drawBattleSelect tail: b 0x491e0 <EventMgr_drawSelect>'],
    [0x491f8, 0xe593201c, 'drawSelect entry: ldr r2, [r3, #0x1c] (close phase)'],
    [0x491fc, 0xe3520008, 'drawSelect entry: cmp r2, #8'],
    [0x49200, 0x0a000092, 'drawSelect entry: beq 0x49450 (close arm)'],
    [0x4945c, 0xe5d32075, 'drawSelect release: ldrb r2, [r3, #0x75]'],
    [0x49468, 0x15c32075, 'drawSelect release: strbne r2, [r3, #0x75] (clear +0x75 after draw)'],
  ];
  for (const [addr, w, why] of pins) {
    assert.equal(BIN.readUInt32LE(addr) >>> 0, w >>> 0, `@0x${addr.toString(16)}: ${why}`);
  }
});

function fakeRenderer() {
  const noop = () => {};
  const canvas = { width: 240, height: 400 };
  const ctx = {
    canvas,
    save: noop, restore: noop, translate: noop, scale: noop,
    drawImage: noop, fillRect: noop, strokeRect: noop, clearRect: noop,
    beginPath: noop, fill: noop, stroke: noop,
    fillStyle: '', strokeStyle: '', globalAlpha: 1,
  };
  return {
    ctx,
    canvas,
    loadImage: async () => ({ width: 10, height: 10 }),
  };
}

test('S10-07: phase 8 release frame still paints battle-choice portraits and gradation', async () => {
  const readJson = (rel) => JSON.parse(fs.readFileSync(rel, 'utf8'));
  const renderer = fakeRenderer();
  const boot = await createRoP3Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus() {},
  });

  // Prepare a battle select (op87) with battle-select latch active (+0x75 = 1)
  boot.session.gamePack = ROP3_PACK;
  boot.session.faces3 = createRoP3FaceState();
  const bt = rop3BattleState(boot.session.faces3);
  bt.e74 = 0;
  bt.e75 = 1;
  bt.mode = 0;
  bt.me = 1;
  bt.you = 2;
  boot.session._executeSelect(87, [20, 44, 45, 46, 9], {});
  assert.equal(boot.session.wait, 'select');

  // Phase 7: battle frame paints portraits/gradation
  boot.session.select.closePhase = 7;
  const p7 = boot.paintBattleFrame();
  assert.ok(p7 !== null, 'phase 7 paints battle frame');
  assert.equal(boot.session.faces3.bt.e75, 1, 'phase 7 keeps e75=1');

  // Phase 8: native drawBattleSelect still paints portraits/gradation on the release frame
  boot.session.select.closePhase = 8;
  const p8 = boot.paintBattleFrame();
  assert.ok(p8 !== null, 'phase 8 release frame still paints battle layer');
  assert.equal(boot.session.faces3.bt.e75, 0, 'drawSelect phase 8 clears +0x75 after drawing the release frame');

  // Next: release tick runs advanceGameTime on closePhase 8, which clears faces3.bt.e75
  boot.session.tick(50);
  assert.equal(boot.session.faces3.bt.e75, 0, 'tick on phase 8 clears e75 at release');

  // Frame following release: portraits/gradation are now gone
  const pNext = boot.paintBattleFrame();
  assert.equal(pNext, null, 'subsequent frame draws no battle select layer');
});
