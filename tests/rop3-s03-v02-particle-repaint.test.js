/** S03-V02 — Input repaints show a regenerated event-particle burst one frame early.
 *
 *  Native:
 *    EventMgr_drawParEff @0x43488 (EventMgr_Render @0x4c360):
 *    0x434b4 calls ParticleOnIdle. A zero live count takes 0x434c0-0x434e8,
 *    regenerating the set and returning without painting that new burst.
 *    Input-only repaints do not invoke ParticleOnIdle or advance event particles.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { LCD_W, LCD_H, decodeStaged, makeSoftwareCanvas } from './rop2-pixel-oracle.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = path.join(ROOT, 'public', 'assets3');

test('S03-V02: input repaint on same frame token reuses cached particle draw list without re-running simulation', async () => {
  const maps = JSON.parse(fs.readFileSync(path.join(BASE, 'maps.json'), 'utf8'));
  const scene = maps.scenes['216'];
  // op78 [1, 15, 7, 4], op13 0x7f, op78 [0, 0, 0, 0]
  const fnHex = '4e010f07040d7f4e00000000';
  scene.conditions = { offset: 7, lengthWidth: 1, count: 1, length: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] };
  scene.functions = { offset: 0, lengthWidth: 2, count: 1, length: fnHex.length / 2, chunks: [{ id: 0, position: 0, length: fnHex.length / 2, hex: fnHex }] };

  const canvas = makeSoftwareCanvas(LCD_W, LCD_H);
  const renderer = {
    ctx: canvas.ctx,
    async loadImage(src) { return { ...decodeStaged(src), __id: src }; },
  };
  const fetchJson = async (name) => (name === 'maps.json' ? maps : JSON.parse(fs.readFileSync(path.join(BASE, name), 'utf8')));
  const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {} });
  boot.enterScene(216);

  let drawCalls = 0;
  const origDraw = boot.session.drawEventParEff3.bind(boot.session);
  boot.session.drawEventParEff3 = (maxFrame, push) => {
    drawCalls += 1;
    return origDraw(maxFrame, push);
  };

  const r1 = await boot.renderRoom({ animate: true, advanceToken: 100 });
  assert.equal(drawCalls, 1, 'scheduled frame runs drawEventParEff3 once');
  assert.ok(r1.evtPar, 'first frame has event particle paint');

  // Input repaint on same scheduled frame token:
  const r2 = await boot.renderRoom({ animate: true, advanceToken: 100 });
  assert.equal(drawCalls, 1, 'input repaint on same token does not run drawEventParEff3 again');
  assert.deepEqual(r2.evtPar, r1.evtPar, 'input repaint returns cached evtPar draw');

  // Advancing to next scheduled frame token runs simulation again:
  const r3 = await boot.renderRoom({ animate: true, advanceToken: 101 });
  assert.equal(drawCalls, 2, 'next scheduled frame token runs drawEventParEff3');
  assert.ok(r3.evtPar, 'next frame has event particle paint');
});
