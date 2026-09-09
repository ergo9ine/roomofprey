/** S01-05: Input-triggered repaints advance the focus effect outside the admitted game frame.
 *
 *  Native:
 *  - EventMgr_KeyPressed @0x4964c -> keyPressedInTextBox @0x48c0c.
 *  - Reveal arm 0x48c88-0x48c90 only copies page length +0x9c to cursor +0x98;
 *    it does not render or advance effect/face animation.
 *  - EventMgr_drawFocusLine @0x43e14: the only focus frame advance is the SP_drawSprite
 *    return plus 1 stored at +0x548 (0x43e70-0x43e78) during EventMgr_Render.
 *  - There is exactly one focus advance per admitted EventMgr_Render frame.
 *
 *  Defect at base:
 *  - rop3RepaintAfterTap passed animate: false, but rop3PaintRoomAndDialogue at app.js:32526
 *    unconditionally passed animate: true to renderRoom.
 *  - paintEventTop at boot.js:686 unconditionally called session.stepFocusLine3,
 *    advancing the focus frame even when advanceToken was unchanged or animate was false.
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

test('S01-05: focus line effect advances only once per admitted frame token; repaints replay without advancing', async () => {
  const maps = JSON.parse(fs.readFileSync(path.join(BASE, 'maps.json'), 'utf8'));
  const canvas = makeSoftwareCanvas(LCD_W, LCD_H);
  const renderer = {
    ctx: canvas.ctx,
    async loadImage(src) { return { ...decodeStaged(src), __id: src }; },
  };
  const fetchJson = async (name) => (name === 'maps.json' ? maps : JSON.parse(fs.readFileSync(path.join(BASE, name), 'utf8')));
  const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {} });
  boot.enterScene(216);

  // Initialize focus line effect at frame 2
  boot.session.evtLayers.focus = { active: true, frame: 2 };
  assert.equal(boot.session.evtLayers.focus.frame, 2, 'focus starts at cell 2');

  // Admitted frame with token 8: paints cell 2, advances to cell 3
  const frame1 = await boot.renderRoom({ animate: true, advanceToken: 8 });
  assert.equal(frame1.focusLine.cell, 2, 'frame 1 renders cell 2');
  assert.equal(boot.session.evtLayers.focus.frame, 3, 'frame 1 advances focus frame to 3');

  // Input-triggered repaint on the same frame (advanceToken: 8, animate: false):
  // Native EventMgr_drawFocusLine @0x43e14 only runs during admitted EventMgr_Render.
  // Repaint must replay the current cell without advancing.
  const frame2 = await boot.renderRoom({ animate: false, advanceToken: 8 });
  assert.equal(frame2.focusLine.cell, 2, 'repaint renders cell 2');
  assert.equal(boot.session.evtLayers.focus.frame, 3, 'repaint with same token must NOT advance focus frame');

  // Direct paintEventTop replay with same token: must not advance
  boot.paintEventTop({ animate: false, advanceToken: 8 });
  assert.equal(boot.session.evtLayers.focus.frame, 3, 'direct paintEventTop with same token must NOT advance focus frame');

  // Next admitted game frame (advanceToken: 9, animate: true):
  const frame3 = await boot.renderRoom({ animate: true, advanceToken: 9 });
  assert.equal(frame3.focusLine.cell, 3, 'frame 3 renders cell 3');
  assert.equal(boot.session.evtLayers.focus.frame, 4, 'frame 3 advances focus frame to 4');
});
