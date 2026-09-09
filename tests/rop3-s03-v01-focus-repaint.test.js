/** S03-V01 — Input repaints must not advance the focus-line sprite between scheduled frames.
 *
 *  Native:
 *    EventMgr_drawFocusLine @0x43e14 (EventMgr_Render @0x4c348):
 *    0x43e34 loads eventManager+0x548; 0x43e70 SP_drawSprite; 0x43e74-0x43e78 stores returned cell+1.
 *    EventMgr_keyPressedInTextBox @0x48c0c / 0x48c88-0x48c90 only updates reveal cursor;
 *    it does not advance or render focus line.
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

test('S03-V01: separate paintEventTop call reuses current scheduled frame focus cell without stepping', async () => {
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

  // Admitted frame with token 10: renders cell 1, advances stored to 2
  await boot.renderRoom({ animate: true, advanceToken: 10, eventTop: false });
  boot.paintEventTop();
  assert.equal(boot.session.evtLayers.focus.frame, 2, 'admitted frame advances focus to 2');

  // Input repaint on same scheduled frame (same token 10):
  await boot.renderRoom({ animate: true, advanceToken: 10, eventTop: false });
  boot.paintEventTop();
  assert.equal(boot.session.evtLayers.focus.frame, 2, 'input repaint on same frame token must not advance focus');
});
