/** S04-04 — Dwell OK does not advance event particles or run ParticleOnIdle.
 *
 *  Native:
 *    MainFrame_KeyPressed @0x6da88 -> EventMgr_KeyPressed:
 *    EventMgr_keyPressedInTextBox @0x48c0c (0x48c20-0x48c2c) ignores key during
 *    counted textbox positive dwell and returns immediately.
 *    EventMgr_drawParEff @0x43488 / ParticleOnIdle @0x85a78 runs only during
 *    scheduled timer frame (EventMgr_Render @0x4c360).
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

test('S04-04: dialogue dwell OK does not rerun event particle simulation on input repaint', async () => {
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

  // Scheduled render
  const r1 = await boot.renderRoom({ animate: true, advanceToken: 455 });
  assert.equal(drawCalls, 1, 'initial scheduled frame runs drawEventParEff3');

  // Counted dialogue with positive dwell
  boot.session.wait = 'dialogue';
  boot.session.dialogue = { rawText: '대화', mode: 2, opcode: 54, dwell: 21 };
  boot.paintDialogue('대화', { opcode: 54, mode: 2 });

  // OK during dwell is ignored (returns 'reveal' / lastKey 'ignored')
  const key = boot.completeDialogueReveal();
  assert.equal(key, 'reveal', 'key consumed during dwell');

  // Input-only repaint following ignored key
  const r2 = await boot.renderRoom({ animate: false, advanceToken: 455 });
  assert.equal(drawCalls, 1, 'ignored dwell key repaint does not trigger drawEventParEff3');
  assert.deepEqual(r2.evtPar, r1.evtPar, 'particle draw output is identical on input repaint');
});
