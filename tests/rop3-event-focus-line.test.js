/** RoP3 op-74 concentration line (EventMgr focus line) — pack 3.
 *
 *  Native: EventMgr_onFunctions' op-74 arm @0x4aef8 reads one signed operand
 *  (@0x4af00-@0x4af0c): 1 -> EventMgr_stopSkip @0x4187c + EventMgr_loadFocusLine
 *  @0x43a48 (@0x4b46c-@0x4b470); any other value -> EventMgr_freeFocusLine
 *  @0x435d4 (@0x4af18). The load latches [em+0x506] := 1, stages
 *  s/SPR_CCTR + i/MGR_CCTR when the slot is empty and zeroes the cell
 *  [em+0x548] (@0x43a64/@0x43a70-@0x43a94). EventMgr_Render calls
 *  EventMgr_drawFocusLine @0x43e14 from @0x4c348 (after drawText, before the
 *  pTone/mosaic fills): action 0, dir 0, s8([em+0x548]) at
 *  (_lcdG half W, half H) (ldrsh [lcd+0x48]/[lcd+0x4a] @0x43e50-@0x43e60),
 *  flags 0x12 (@0x43e64), and SP_drawSprite's returned frame + 1 is stored
 *  back (@0x43e74-@0x43e78).
 *
 *  The test drives the real VM opcode (a synthetic SCR_M_216 function chunk)
 *  and the real boot.renderRoom/paintEventTop paint path on the software
 *  canvas; the control boot runs the same script with operand 0.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';
import {
  createEvtLayers3, evtLoadFocusLine3, evtFreeFocusLine3, evtStepFocusLine3, evtFocusLineCell3,
  evtReleaseLayers3,
} from '../src/game/rop3/evtlayers3.js';
import { LCD_W, LCD_H, decodeStaged, makeSoftwareCanvas, changedBox } from './rop2-pixel-oracle.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = path.join(ROOT, 'public', 'assets3');
const sha = (px) => crypto.createHash('sha256').update(px).digest('hex');

/** Boot on the real pack-3 data with scene 216's entry script replaced:
 *  op74 [operand], op13 delay 10, op74 [0] (frees / no-op). */
async function bootWithFocusScript(operand) {
  const maps = JSON.parse(fs.readFileSync(path.join(BASE, 'maps.json'), 'utf8'));
  const scene = maps.scenes['216'];
  const fnHex = `4a${operand.toString(16).padStart(2, '0')}0d0a4a00`;
  scene.conditions = { offset: 7, lengthWidth: 1, count: 1, length: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] };
  scene.functions = { offset: 0, lengthWidth: 2, count: 1, length: fnHex.length / 2, chunks: [{ id: 0, position: 0, length: fnHex.length / 2, hex: fnHex }] };
  const canvas = makeSoftwareCanvas(LCD_W, LCD_H);
  const fillRect = canvas.ctx.fillRect.bind(canvas.ctx);
  canvas.ctx.fillRect = (x, y, w, h) => {
    if (canvas.ctx.fillStyle === '#000') canvas.ctx.fillStyle = '#000000';
    return fillRect(x, y, w, h);
  };
  const renderer = {
    ctx: canvas.ctx,
    async loadImage(src) { return { ...decodeStaged(src), __id: src }; },
  };
  const fetchJson = async (name) => (name === 'maps.json' ? maps : JSON.parse(fs.readFileSync(path.join(BASE, name), 'utf8')));
  const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {} });
  boot.enterScene(216);
  return { boot, canvas };
}

test('evtlayers3 focus cells: load zeroes the frame, step stores returned+1, free keeps the frame', () => {
  const layers = createEvtLayers3();
  assert.deepEqual(layers.focus, { active: false, frame: 0 });
  evtLoadFocusLine3(layers);
  assert.deepEqual(layers.focus, { active: true, frame: 0 }, 'EventMgr_loadFocusLine @0x43a94: cell := 0');
  assert.equal(evtFocusLineCell3(layers), 0);
  evtStepFocusLine3(layers, 3);
  assert.equal(layers.focus.frame, 4, '@0x43e74: stored = SP_drawSprite returned + 1');
  evtLoadFocusLine3(layers);
  assert.equal(layers.focus.frame, 0, 'a reload restarts the animation');
  layers.focus.frame = 0xfe;
  assert.equal(evtFocusLineCell3(layers), -2, 'the draw reads the cell as s8 (ldrb + lsl/asr #24)');
  evtStepFocusLine3(layers, 0);
  assert.equal(layers.focus.frame, 1, 'the stored byte wraps through 0xff');
  layers.focus.frame = 9;
  evtFreeFocusLine3(layers);
  assert.deepEqual(layers.focus, { active: false, frame: 9 }, '@0x435d4 clears only the latch');
  evtReleaseLayers3(layers);
  assert.deepEqual(layers.focus, { active: false, frame: 0 }, 'EventMgr_releaseRes frees the layer on map load');
});

test('[P3-S03-06] opcode 74 operand 1 paints the centred CCTR cell and advances it every event frame', async () => {
  const { boot, canvas } = await bootWithFocusScript(1);
  const control = await bootWithFocusScript(0);
  const room = await boot.renderRoom();
  const controlRoom = await control.boot.renderRoom();
  assert.deepEqual(room.focusLine, { cell: 0, drawn: 8, drawnCell: 0 },
    'EventMgr_drawFocusLine: s/SPR_CCTR action 0 dir 0 cell 0 -> eight parts at the LCD centre');
  assert.equal(controlRoom.focusLine, null, 'operand 0 frees the line (nothing is painted)');
  assert.ok(room.mapFx.overlays.includes('focusLine:0'), 'the focus layer paints after the fills');
  assert.notEqual(sha(canvas.px), sha(control.canvas.px), 'the focus line changes the frame');
  const box = changedBox(control.canvas.px, canvas.px, LCD_W, LCD_H);
  assert.ok(box, 'the focus line painted pixels');
  assert.equal(box[0], 0, 'CCTR spans the full LCD width (the native sprite box is wider than the screen)');
  assert.equal(box[0] + box[2], LCD_W, 'CCTR reaches the right LCD edge');
  assert.ok(box[1] <= LCD_H / 2 && box[1] + box[3] >= LCD_H / 2, 'the draw is centred on the LCD');

  // One EventMgr_Render per paint: the counter advances 0,1,2,3,4,5 (the
  // native stores SP_drawSprite's returned frame + 1), while the DRAWN cell
  // clamps an out-of-range request to 0 (cell 4 of SPR_CCTR is empty).
  const cells = [room.focusLine.drawnCell];
  const requests = [room.focusLine.cell];
  for (let i = 0; i < 5; i += 1) {
    const frame = (await boot.renderRoom()).focusLine;
    cells.push(frame.drawnCell); requests.push(frame.cell);
  }
  assert.deepEqual(requests, [0, 1, 2, 3, 4, 5], 'the stored cell byte walks 0..5');
  assert.deepEqual(cells, [0, 1, 2, 3, 4, 0], 'the drawn cell clamps the out-of-range request to 0');
  assert.equal((await control.boot.renderRoom()).focusLine, null, 'the control stays free');

  // The scripted delay runs out: op74 [0] frees the line (@0x4af18).
  let guard = 0;
  while (boot.session.evtLayers.focus.active && guard < 40) {
    boot.tick(50); control.boot.tick(50);
    await boot.renderRoom(); await control.boot.renderRoom();
    guard += 1;
  }
  assert.equal(boot.session.evtLayers.focus.active, false, 'op74 [0] cleared the latch');
  const after = await boot.renderRoom();
  assert.equal(after.focusLine, null, 'no focus layer once freed');
  assert.equal(sha(canvas.px), sha(control.canvas.px), "the freed frame matches the control's room exactly");
});
