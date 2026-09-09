/** S04-02 — Revealing dialogue does not advance the focus-line animation again in the same scheduled frame.
 *
 *  Native:
 *    EventMgr_keyPressedInTextBox @0x48c0c: 0x48c88-0x48c90 copies cached page length to reveal cursor and returns.
 *    It does not draw or change eventManager+0x548.
 *    EventMgr_drawFocusLine @0x43e14 runs only during EventMgr_Render @0x4c348.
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

test('S04-02: completeDialogueReveal does not advance focus line cell', async () => {
  const maps = JSON.parse(fs.readFileSync(path.join(BASE, 'maps.json'), 'utf8'));
  const canvas = makeSoftwareCanvas(LCD_W, LCD_H);
  const renderer = {
    ctx: canvas.ctx,
    async loadImage(src) { return { ...decodeStaged(src), __id: src }; },
  };
  const fetchJson = async (name) => (name === 'maps.json' ? maps : JSON.parse(fs.readFileSync(path.join(BASE, name), 'utf8')));
  const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {} });
  boot.enterScene(216);

  boot.session.evtLayers.focus = { active: true, frame: 1 };

  // Admitted frame with token 20
  await boot.renderRoom({ animate: true, advanceToken: 20 });
  assert.equal(boot.session.evtLayers.focus.frame, 2, 'admitted frame advances focus to 2');

  // Complete typewriter reveal (simulate OK press to reveal text)
  boot.session.wait = 'dialogue';
  boot.session.dialogue = { rawText: '테스트', mode: 2, opcode: 48 };
  boot.paintDialogue('테스트', { opcode: 48, mode: 2 });
  boot.tickDialogueReveal();
  const key = boot.completeDialogueReveal();
  assert.equal(key, 'reveal', 'dialogue reveal returns reveal');

  // Subsequent input repaint on the same frame
  const repaint = await boot.renderRoom({ animate: false, advanceToken: 20 });
  assert.equal(repaint.focusLine.cell, 1, 'repaint keeps previously drawn cell 1');
  assert.equal(boot.session.evtLayers.focus.frame, 2, 'focus frame remains 2');
});
