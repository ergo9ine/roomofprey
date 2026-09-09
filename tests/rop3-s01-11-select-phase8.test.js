/** S01-11 — close phase 8 draws no choice.
 *
 *  Native rule (guest3.arm32): EventMgr_drawSelect @0x491e0 reads
 *  _evtNtPopup+0x1c at 0x491f8 and branches straight to 0x49450 when it is 8;
 *  that arm calls closeEvtPopup (0x419d8), clears the battle-select byte
 *  [em+0x75] and returns without drawing a row, checkbox, label or STimer
 *  (the phase 1..7 fade/advance arms are 0x4921c-0x4942c).
 *  EventMgr_Render calls drawSelect (0x4c32c) BEFORE drawBattleSelect
 *  (0x4c368), so the +0x75 clear also suppresses the battle choice on that
 *  frame.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { rop3SelectPopup, rop3SelectDrawPlan } from '../src/render/rop3/selectbar.js';
import { createRoP3SelectAdapter } from '../src/ui/rop3/select.js';

const LABELS = ['첫 번째 선택', '두 번째 선택'];
const popup = rop3SelectPopup({ op: 90, labels: LABELS, lcdW: 240, lcdH: 400, showY: 0 });

test('S01-11: the phase-8 draw plan is empty', () => {
  const phase7 = rop3SelectDrawPlan(popup, LABELS, { cursor: 0, phase: 7, CX: 120 });
  assert.ok(phase7.calls.length > 0, 'phase 7 still paints the fade');
  const phase8 = rop3SelectDrawPlan(popup, LABELS, { cursor: 0, phase: 8, CX: 120 });
  assert.deepEqual([phase8.calls.length, phase8.texts.length, phase8.rows.length, phase8.stimer], [0, 0, 0, null],
    'EventMgr_drawSelect @0x49450 draws nothing on the cleared closing phase');
});

test('S01-11: the mounted select surface paints no pixels on phase 8', () => {
  const published = [];
  const ctx2d = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {}, rect() {}, roundRect() {}, strokeRect() {}, clearRect() {},
    fillRect() {}, putImageData() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage() {},
  };
  const session = {
    selectState: () => ({ options: LABELS.map((labelText) => ({ labelText })), selected: 0, closePhase: 8, id: 's', opcode: 90 }),
    selectBack: () => true, selectShift: () => ({}), selectConfirm: () => ({}),
  };
  const adapter = createRoP3SelectAdapter({
    publish: (key, value) => published.push([key, value]), session, ctx: ctx2d,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: 0,
    paintAssets: () => ({}),
    selectFrameNo: 0,
  });
  adapter.mount();
  adapter.paint();
  const audit = JSON.parse(published.filter(([k]) => k === 'rop3SelectPaintAudit').at(-1)[1]);
  assert.deepEqual([audit.fills, audit.blends, audit.texts], [0, 0, 0], 'the native cleared arm executes no fill/blend/text');
  const rows = JSON.parse(published.filter(([k]) => k === 'rop3SelectPaint').at(-1)[1]);
  assert.deepEqual(rows.rows, [], 'no row rect is published for the cleared frame');
});
