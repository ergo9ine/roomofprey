/** S15-04 / S15-05 — the game-over collection save is the native QuickSave band.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - EventMgr_drawGameOver @0x442a8 enters state 3, then 0x44528-0x4452c
 *     installs QuickSave_OnMsgOpen(1) @0x530cc. That render is still the
 *     game-over fade: QuickSave_Render is NOT drawn on the opening frame.
 *   - QuickSave_Render @0x532c8: SysMenu_ProcessSave @0x531e8 runs first
 *     (first following render 3 -> 2, second 2 -> 1 + the write), then the
 *     band DM_FillRectBlendingRGB(CX-0x70, CY-0x17, 0xe1, 0x28, mode 3,
 *     0x6e685c) @0x53338 + HF_DrawTextOutline(0xdbd6cf, outline 0x494949,
 *     y = CY-3-(HEIGHT_HAN>>1)=192) @0x53364 — the SAME band for the busy
 *     (0x12) and done (0x13) notices, independent of _popMsg.width.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3GameOverAdapter } from '../src/ui/rop3/index.js';
import { ROP3_GAMEOVER_STATE } from '../src/render/rop3/gameover.js';
import { ROP3_POPUP_MSG } from '../src/ui/rop3/popup.js';
import { createBitmapFont } from '../src/render/font.js';
import { layoutRoP3Text, drawRoP3Page } from '../src/render/rop3/text.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const CONTENT = readJson(path.join(A3, 'content.json'));
const T_SYS = CONTENT.textBanks['t/T_SYS'].entries;
const BUSY_TEXT = T_SYS[ROP3_POPUP_MSG.COLLECTING];
const DONE_TEXT = T_SYS[ROP3_POPUP_MSG.COLLECTED];
const FONT = createBitmapFont(readJson(path.join(A3, 'font-glyphs.json')));

function fakeCanvas() {
  const W = 240; const H = 400;
  const ops = [];
  const ctx = {
    canvas: { width: W, height: H }, globalAlpha: 1, fillStyle: '', textBaseline: '', globalCompositeOperation: 'source-over',
    save() {}, restore() {}, translate() {}, scale() {},
    fillRect: (x, y, w, h) => ops.push({ op: 'fillRect', x, y, w, h }),
    drawImage: (img, x, y) => ops.push({ op: 'drawImage', x, y }),
    fillText: (t, x, y) => ops.push({ op: 'fillText', t, x, y }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push({ op: 'putImageData', x, y, w: data.width, h: data.height }),
  };
  return { ctx, ops };
}

function harness() {
  const { ctx, ops } = fakeCanvas();
  const published = new Map();
  let saves = 0;
  const adapter = createRoP3GameOverAdapter({
    ctx,
    content: () => CONTENT,
    assets: () => ({ font: { font: FONT, layout: layoutRoP3Text, drawPage: drawRoP3Page }, banks: {}, gbm: {}, sprites: {}, spriteImages: {} }),
    publish: (key, value) => published.set(key, value),
    session: {
      gameoverId: () => 5,
      gameoverWait: () => ({ release: () => true }),
      gameoverFlushEndings: () => {},
      gameoverResolve: () => {},
      gameoverCollectionSave: () => { saves += 1; return true; },
    },
  });
  adapter.mount({ endingId: 5 });
  return { adapter, ops, published, writes: () => saves };
}

function modalAudit(published) {
  const raw = published.get('rop3GameOverModalPaint');
  assert.ok(typeof raw === 'string' && raw.length > 0, 'gameover modal paint audit published');
  return JSON.parse(raw);
}

function tickUntil(adapter, predicate, budget = 8) {
  for (let i = 0; i < budget; i += 1) {
    if (predicate()) return;
    adapter.tick(50);
  }
  assert.ok(predicate(), 'gameover modal reached the expected step');
}

test('S15-04 both notices paint the native 225x40 mode-3 band at (8,177)', () => {
  const { adapter, ops, published } = harness();
  for (let f = 0; f < 81; f += 1) adapter.tick(50);
  assert.equal(adapter.status().state, ROP3_GAMEOVER_STATE.SAVE_WAIT);
  tickUntil(adapter, () => adapter.status().saveStep === 2); // first QuickSave_Render (busy)
  ops.length = 0;
  adapter.paint();
  const busy = modalAudit(published);
  const busyBand = busy.audit.find((a) => a.kind === 'fillBlend');
  assert.deepEqual({ x: busyBand.x, y: busyBand.y, w: busyBand.w, h: busyBand.h, mode: busyBand.mode },
    { x: 8, y: 177, w: 225, h: 40, mode: 3 }, 'DM_FillRectBlendingRGB @0x53338');
  const busyText = busy.audit.find((a) => a.kind === 'hftext');
  assert.deepEqual({ x: busyText.x, y: busyText.y, outline: busyText.outline }, { x: 120, y: 192, outline: 0x494949 }, 'MenuFrame_drawPopupOnlyMsgY @0x53364');
  assert.equal(published.get('rop3GameOverModal'), BUSY_TEXT);
  assert.ok(ops.some((o) => o.op === 'putImageData' && o.x === 8 && o.y === 177 && o.w === 225 && o.h === 40),
    'the busy notice blends exactly (8,177) 225x40');
  assert.ok(!ops.some((o) => o.op === 'fillRect' && o.x === 80 && o.y === 190 && o.w === 80 && o.h === 19),
    'no 80x19 black busy popup');

  tickUntil(adapter, () => adapter.status().saveDone === true); // second render: the write + done
  ops.length = 0;
  adapter.paint();
  const done = modalAudit(published);
  const doneBand = done.audit.find((a) => a.kind === 'fillBlend');
  assert.deepEqual({ x: doneBand.x, y: doneBand.y, w: doneBand.w, h: doneBand.h },
    { x: 8, y: 177, w: 225, h: 40 }, 'the done notice uses the same band');
  assert.equal(published.get('rop3GameOverModal'), DONE_TEXT);
  assert.ok(!ops.some((o) => o.op === 'fillRect' && o.x === 0 && o.y === 190 && o.w === 240 && o.h === 19),
    'no 240x19 black done popup');
});

test('S15-05 the opening render shows the fade; the next two renders step 3->2->1', () => {
  const { adapter, ops, published, writes } = harness();
  for (let f = 0; f < 81; f += 1) adapter.tick(50);
  assert.equal(adapter.status().saveStep, 3, 'opening tick: QuickSave_OnMsgOpen sets step 3');
  assert.equal(adapter.status().modalMsgId, ROP3_POPUP_MSG.COLLECTING);
  ops.length = 0;
  adapter.paint();
  assert.equal(published.has('rop3GameOverModalPaint'), false, 'opening frame: no QuickSave band yet');
  assert.ok(!ops.some((o) => o.op === 'putImageData' && o.x === 8 && o.y === 177), 'opening frame draws the final game-over fade only');
  assert.equal(writes(), 0);
  adapter.tick(50); // first following render
  assert.equal(adapter.status().saveStep, 2, 'first QuickSave_Render: SysMenu_ProcessSave 3 -> 2');
  adapter.tick(50); // second following render
  assert.equal(adapter.status().saveStep, 1, 'second QuickSave_Render: write + 2 -> 1');
  assert.equal(writes(), 1, 'exactly one collection write');
  assert.equal(adapter.status().modalMsgId, ROP3_POPUP_MSG.COLLECTED);
});
