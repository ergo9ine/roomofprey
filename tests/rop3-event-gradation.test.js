/** RoP3 op-75 gradation interlude — pack 3.
 *
 *  Native: EventMgr_setScreenEffect's op-75 slice @0x45494 writes b0 to
 *  [em+0x54d] (mode, @0x454b8) and b1 to [em+0x54c] (on, @0x454bc); b1 == 0
 *  runs EventMgr_freeGradation @0x43594 (@0x456f4), otherwise
 *  EventMgr_loadGradation @0x43988: i/IMG_GRA (@0x439ac-@0x439b8),
 *  s/SPR_EVT_07 + i/MGR_EVT_07 (sprintf with constant 7, @0x439d8-@0x43a0c),
 *  phase := 1, motion := 0, vertical offset := 0 (@0x43a1c-@0x43a24).
 *  EventMgr_Render calls EventMgr_drawGradation @0x4645c at @0x4c358 while
 *  [em+0x54c] is set (@0x4c140):
 *   - the animated EVT_07 cell at (halfW, halfH - s8(offset)), returned+1
 *     stored back (@0x46490-@0x46508);
 *   - mode != 0: DM_SetFgColor(0x55524a) + side panels [0,144,32,98] and
 *     [208,144,32,98] (@0x46794-@0x46810);
 *   - DM_SetFgColor(0) + black masks [0,0,W,halfH-56] and
 *     [0,halfH+26+imgH,W,halfH-26-imgH] (@0x46518-@0x46574);
 *   - i/IMG_GRA tiles at x = k*imgW (k = 0..W/imgW), y halfH-56 (flip 0x10)
 *     and halfH+26 (flip 4: the lower band is vertically mirrored), blend 3 /
 *     alpha 255 / 100% / top-left anchor 9 (@0x46578-@0x466c8);
 *   - the phase/motion/offset walk (@0x466cc-@0x46838).
 *
 *  The integration test drives the real VM opcode (a synthetic SCR_M_216
 *  entry chunk) and the real boot.renderRoom paint path on the software canvas.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';
import {
  createEvtLayers3, evtSetGradation3, evtFreeGradation3, evtGradationFrame3, evtGradationGeometry3,
  evtReleaseLayers3,
} from '../src/game/rop3/evtlayers3.js';
import { LCD_W, LCD_H, decodeStaged, makeSoftwareCanvas, pixelAt, changedBox } from './rop2-pixel-oracle.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = path.join(ROOT, 'public', 'assets3');
const sha = (px) => crypto.createHash('sha256').update(px).digest('hex');
const PANEL_565 = [82, 81, 74]; // 0x55524a through DM_SetFgColor's 565 pack

/** Boot on the real pack-3 data with scene 216's entry script replaced:
 *  op75 [a,b], op13 delay, op75 [0,0]. */
async function bootWithGradationScript(a, b, delay) {
  const maps = JSON.parse(fs.readFileSync(path.join(BASE, 'maps.json'), 'utf8'));
  const scene = maps.scenes['216'];
  const fnHex = `4b${a.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}0d${delay.toString(16).padStart(2, '0')}4b0000`;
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

test('evtlayers3 gradation: op-75 set/free cells and the native phase walk', () => {
  const layers = createEvtLayers3();
  assert.deepEqual(layers.gradation, { on: 0, mode: 0, phase: 0, motion: 0, offset: 0, cell: 0 });
  evtSetGradation3(layers, 1, 1);
  assert.deepEqual(layers.gradation, { on: 1, mode: 1, phase: 1, motion: 0, offset: 0, cell: 0 },
    'loadGradation @0x43a1c-@0x43a24: phase 1, motion 0, offset 0 (the sprite load zeroed the cell)');
  evtSetGradation3(layers, 1, 0);
  assert.equal(layers.gradation.on, 0, 'b1 == 0 frees the layer');
  assert.equal(layers.gradation.phase, 0, 'freeGradation @0x435c0: [em+0x5ac] := 0');
  layers.gradation.cell = 9;
  layers.gradation.offset = 7;
  evtFreeGradation3(layers);
  assert.deepEqual([layers.gradation.cell, layers.gradation.offset], [9, 7], 'the free keeps the stale cells');

  // maxFrame: action 0 -> 2, action 1 -> 0, action 2 -> 1, action 3 -> 0.
  const maxFrameOf = (action) => ({ 0: 2, 1: 0, 2: 1, 3: 0 }[action] ?? -1);
  const st = createEvtLayers3();
  evtSetGradation3(st, 0, 1);
  const trace = [];
  for (let i = 0; i < 45; i += 1) {
    const f = evtGradationFrame3(st, maxFrameOf);
    trace.push([i, f.action, f.cell, f.offset, st.gradation.phase, st.gradation.motion]);
  }
  // phase 1: action 0 walks 0..2; the frame AFTER drawing maxFrame overruns
  // (the stored cell maxFrame+1 is compared, @0x4672c-@0x46758) -> motion 1,
  // phase 2, cell 0.
  assert.deepEqual(trace.slice(0, 5).map((r) => [r[1], r[2], r[4], r[5]]), [
    [0, 0, 1, 0], [0, 1, 1, 0], [0, 2, 2, 1], [1, 0, 2, 1], [1, 0, 2, 1],
  ]);
  // phase 2: offset++ every draw; s8(offset) > 0x22 (34) -> phase 3
  assert.deepEqual(trace[3][3], 0, 'the first phase-2 frame draws offset 0 (then stores 1)');
  assert.deepEqual(trace[37][3], 34);
  assert.equal(trace[37][4], 3, 'phase 3 starts when the stored offset passed 34');
  // phase 3 then walks action 1 -> 2 -> 3 and freezes in phase 4.
  assert.ok(trace.some((r) => r[1] === 2 && r[4] === 3), 'action 2 plays in phase 3');
  assert.ok(trace.some((r) => r[1] === 3 && r[4] === 4), 'action 3 then phase 4');
  const tail = trace.at(-1);
  assert.deepEqual([tail[4], tail[5]], [4, 3], 'phase 4 keeps the last motion and stops advancing the scroll');

  const released = createEvtLayers3();
  evtSetGradation3(released, 1, 1);
  evtReleaseLayers3(released);
  assert.equal(released.gradation.on, 0, 'EventMgr_releaseRes frees the gradation on map load');
});

test('evtlayers3 gradation geometry: mode-1 panels, black masks and the IMG_GRA tile rows', () => {
  const geo = evtGradationGeometry3(1, 240, 400, 8, 16);
  assert.deepEqual(geo.panels, [
    { x: 0, y: 144, w: 32, h: 98 },
    { x: 208, y: 144, w: 32, h: 98 },
  ], 'mode 1 side panels at halfH-0x38, w halfW-0x58, h imgH+0x52');
  assert.equal(geo.panelColor, 0x55524a);
  assert.deepEqual(geo.masks, [
    { x: 0, y: 0, w: 240, h: 144 },
    { x: 0, y: 242, w: 240, h: 158 },
  ], 'black masks above halfH-0x38 and below halfH+0x1a+imgH');
  assert.equal(geo.tiles.length, 62, 'W/imgW+1 = 31 tiles x two rows');
  assert.deepEqual(geo.tiles.slice(0, 4), [
    { x: 0, y: 144, flip: 0x10 }, { x: 0, y: 226, flip: 4 },
    { x: 8, y: 144, flip: 0x10 }, { x: 8, y: 226, flip: 4 },
  ], 'upper row flip 0x10 (@0x465d0/@0x465e0), lower row flip 4 (@0x4664c/@0x46658)');
  assert.deepEqual(geo.sprite, { x: 120, y: 200 }, 'the EVT_07 cell anchor is the LCD centre');
  const flat = evtGradationGeometry3(0, 240, 400, 8, 16);
  assert.deepEqual(flat.panels, [], 'mode 0 skips the side panels');
  assert.deepEqual(flat.masks, geo.masks);
});

test('[P3-S03-03] opcode 75 [1,1] paints the gradation interlude (panels, masks, bands, animated sprite)', async () => {
  const { boot, canvas } = await bootWithGradationScript(1, 1, 0xff);
  const control = await bootWithGradationScript(1, 0, 0xff);

  const first = await boot.renderRoom();
  const flat = await control.boot.renderRoom();
  assert.equal(flat.gradation, null, 'op75 [1,0] frees the layer (nothing is painted)');
  assert.deepEqual(
    { action: first.gradation.action, cell: first.gradation.cell, offset: first.gradation.offset, mode: first.gradation.mode, tiles: first.gradation.tiles, spriteDrawn: first.gradation.spriteDrawn },
    { action: 0, cell: 0, offset: 0, mode: 1, tiles: 62, spriteDrawn: 1 },
    'EventMgr_drawGradation frame 0: EVT_07 cell 0, 31 tiles x 2 rows',
  );
  assert.notEqual(sha(canvas.px), sha(control.canvas.px), 'the interlude changes the frame');
  assert.deepEqual(pixelAt(canvas.px, LCD_W, 5, 180), [...PANEL_565, 255], 'mode-1 left panel 0x55524a at [0,144,32,98]');
  assert.deepEqual(pixelAt(canvas.px, LCD_W, 235, 180), [...PANEL_565, 255], 'mode-1 right panel at [208,144,32,98]');
  assert.deepEqual(pixelAt(canvas.px, LCD_W, 5, 50), [0, 0, 0, 255], 'black mask above halfH-56');
  assert.deepEqual(pixelAt(canvas.px, LCD_W, 5, 300), [0, 0, 0, 255], 'black mask below halfH+26+imgH');
  assert.notDeepEqual(pixelAt(canvas.px, LCD_W, 5, 150), [...PANEL_565, 255], 'the IMG_GRA band multiplies over the panel at halfH-56');
  // The upper band is plain (flip 0x10) so it runs dark->white downwards
  // (@0x465d0/@0x465e0); the lower band carries flip 4 (@0x4664c/@0x46658),
  // which GM_DrawImageBlendingClip565 turns into a bottom-up source walk
  // (@0x608e0-@0x608e4 -> @0x618a8, srcY+height-1 at @0x618c0-@0x618cc).
  assert.deepEqual(pixelAt(canvas.px, LCD_W, 5, 144), [0, 0, 0, 255], 'upper band row 0 = source row 0');
  assert.deepEqual(pixelAt(canvas.px, LCD_W, 5, 159), [74, 73, 66, 255], 'upper band row 15 = source row 15');
  assert.deepEqual(pixelAt(canvas.px, LCD_W, 5, 226), [74, 73, 66, 255], 'lower band row 0 = source row 15 (flip 4)');
  assert.deepEqual(pixelAt(canvas.px, LCD_W, 5, 230), [57, 56, 49, 255], 'lower band row 4 = source row 11 (flip 4)');
  assert.deepEqual(pixelAt(canvas.px, LCD_W, 5, 241), [0, 0, 0, 255], 'lower band row 15 = source row 0 (flip 4)');
  const box = changedBox(control.canvas.px, canvas.px, LCD_W, LCD_H);
  assert.ok(box && box[2] === LCD_W && box[3] > 200, `the interlude covers the LCD width (${JSON.stringify(box)})`);

  // The next EventMgr_Render advances the EVT_07 cell (0,1,2...) at offset 0.
  const cells = [first.gradation.cell];
  for (let i = 0; i < 3; i += 1) cells.push((await boot.renderRoom()).gradation.cell);
  assert.deepEqual(cells, [0, 1, 2, 3], 'one cell per rendered event frame');

  // Walk the whole interlude on a FRESH boot: action 0 (46 cells) -> motion 1 /
  // phase 2 with the vertical scroll -> action 2 -> action 3 -> phase 4.
  const walk = await bootWithGradationScript(1, 1, 0xff);
  const marks = {};
  for (let frame = 0; frame < 132; frame += 1) {
    const g = (await walk.boot.renderRoom()).gradation;
    const st = walk.boot.session.evtLayers.gradation;
    if (frame === 45) marks.action0LastCell = g.cell;
    if (frame === 46) marks.afterPhase1 = [g.action, g.cell, st.phase, st.motion];
    if (frame === 80) marks.scrollEnd = [g.offset, st.phase];
    if (frame === 82) marks.action2Start = [g.action, st.phase];
    if (frame === 122) marks.action3Start = [g.action, st.phase];
  }
  assert.equal(marks.action0LastCell, 45, 'action 0 ends at maxFrame 45');
  assert.deepEqual(marks.afterPhase1, [1, 0, 2, 1], 'overrun @0x46818: motion 1, phase 2, cell 0');
  assert.deepEqual(marks.scrollEnd, [34, 3], 'offset walks to 34 and phase 3 begins at 35 (@0x46770-@0x46790)');
  assert.deepEqual(marks.action2Start, [2, 3], 'phase 3 then plays action 2');
  assert.deepEqual(marks.action3Start, [3, 4], 'action 3 follows; phase 4 is the frozen arm');
  const final = walk.boot.session.evtLayers.gradation;
  assert.deepEqual([final.phase, final.motion, final.offset], [4, 3, 35], 'phase 4 stops the scroll (action 3 maxFrame 0)');
});

test('[P3-S03-03] opcode 75 [_,0] frees the interlude and the next frame matches the never-loaded room', async () => {
  const { boot, canvas } = await bootWithGradationScript(1, 1, 10);
  const control = await bootWithGradationScript(1, 0, 10);
  await boot.renderRoom();
  await control.boot.renderRoom();
  assert.notEqual(sha(canvas.px), sha(control.canvas.px), 'the interlude is visible while loaded');
  let guard = 0;
  while (boot.session.evtLayers.gradation.on && guard < 40) {
    boot.tick(50); control.boot.tick(50);
    await boot.renderRoom(); await control.boot.renderRoom();
    guard += 1;
  }
  assert.equal(boot.session.evtLayers.gradation.on, 0, 'op75 [0,0] ran freeGradation @0x43594');
  const after = await boot.renderRoom();
  assert.equal(after.gradation, null, 'no interlude layer after the free');
  assert.equal(sha(canvas.px), sha(control.canvas.px), "the freed frame matches the room without the interlude");
});
