/** P4-C10: the op77 caption plate on the text machine and on the frame (B-S08 design).
 *
 *  Ground truth: the shipped game under unicorn (tools/rop-audit/rop4_game_oracle.py: GameImpl::update + SDKCanvas::paint per frame at
 *  33 ms), the opening of a fresh install with no input (scene 0 -> 48 -> 163; scene 163 F0). EventMgr cells after the frame and the
 *  frame's EFont::DrawSDKString call (x, y, width, [start, ., end, mode, fore, back, sb, fp, b3]):
 *    f12  op77(0): +0x328 1, +0x32a 0, mode 2, maxLines 5, wrap 284, size 12, cur 12, plen 12, full 1, lines 1
 *         text (180, 115, 284, [0, 0, 12, 1, 0xffffff, 0, 0, 0, 1])
 *    f13  op77(1): +0x32a 1, size 61, cur 61, plen 61, lines 2: text (180, 107, 284, [0, 0, 61, 1, ...]), the same every frame to f97
 *    f98  op76: +0x328 0, +0x32a -1, maxLines 2, size 0, cur 0, start 0, lines 0, full 0 (plen 61 and mode 2 stay): no text
 *  In every frame the text is drawn BEFORE op97's palette tone (fillA 0, 0, 360, 240): the plate fades with the tone. A tap or an OK
 *  release inside the window reaches KeyPressedInTextBox, which the flag makes swallow it (@0x858dc): the cells do not change.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP4Boot } from '../src/game/rop4/boot.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { rop4BgDims } from '../src/resources/rop4/bgdims.js';
import {
  sceneView, createTextBox, initTextBox, openPlate, closePlate, keyPressedInTextBox,
} from '../src/game/rop4/textbox4.js';
import { maxLinesForOp, openDialogueBox } from '../src/render/rop4/dialoguepaint.js';
import { EVTFX4 } from '../src/game/rop4/evtfx4.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
const bankOf = (id) => scenario.byScene.get(id) ?? scenario.bySystem.get(id);
const bytesOf = (bankId, id) => {
  const b = Uint8Array.from(Buffer.from(bankOf(bankId).strings.entries.find((e) => e.id === id).hex, 'hex'));
  return b[b.length - 1] === 0 ? b.subarray(0, b.length - 1) : b;
};
const viewOf = (bankId) => { const d = rop4BgDims(bankOf(bankId).header.bg); return sceneView(400, 240, d.w, d.h); };
const cells = (st) => ({
  f328: st.f328, id: st.id, mode: st.mode, maxLines: st.maxLines, wrap: st.wrap, size: st.size, cur: st.cur, plen: st.plen,
  full: st.full, lines: st.lines, start: st.start,
});

test('openPlate is the op77 case: the cells of the shipped opening (unicorn f12 / f13)', () => {
  const view = viewOf(163);
  assert.deepEqual([view.viewX, view.viewW], [18, 324], 'Scene::InitVar: the 324-wide room centred in the 360-wide frame');
  const st = createTextBox();
  initTextBox(st);
  openPlate(st, { bytes: bytesOf(163, 0), id: 0, view });
  assert.deepEqual(cells(st), { f328: 1, id: 0, mode: 2, maxLines: 5, wrap: 284, size: 12, cur: 12, plen: 12, full: 1, lines: 1, start: 0 });
  openPlate(st, { bytes: bytesOf(163, 1), id: 1, view });
  assert.deepEqual(cells(st), { f328: 1, id: 1, mode: 2, maxLines: 5, wrap: 284, size: 61, cur: 61, plen: 61, full: 1, lines: 2, start: 0 });
  assert.deepEqual(st.events, [], 'the first glyph is short of the page end: no SetTextNextBut(2) (@0x849c8)');
});

test('the plate swallows an OK release (KeyPressedInTextBox @0x858dc); closePlate is op76 (unicorn f98)', () => {
  const st = createTextBox();
  initTextBox(st);
  openPlate(st, { bytes: bytesOf(163, 1), id: 1, view: viewOf(163) });
  const before = cells(st);
  assert.equal(keyPressedInTextBox(st), 'wait');
  assert.deepEqual(cells(st), before, 'the tap / OK release of unicorn f31 changes nothing');
  closePlate(st);
  assert.deepEqual(cells(st), { f328: 0, id: -1, mode: 2, maxLines: 2, wrap: 284, size: 0, cur: 0, plen: 61, full: 0, lines: 0, start: 0 });
});

test('a string the bank does not hold leaves no box and no string, so the page walk does nothing (SetTextBox @0x8060c / @0x80614, SetCurLineLength @0x848e0)', () => {
  const st = createTextBox();
  initTextBox(st);
  openPlate(st, { bytes: bytesOf(163, 1), id: 1, view: viewOf(163) });
  openPlate(st, { bytes: null, id: 12, view: viewOf(163) });
  assert.deepEqual([st.id, st.bytes, st.f328, st.maxLines, st.cur, st.plen], [-1, null, 1, 5, 61, 61]);
});

test('every shipped plate fits one page of its scene: no tap can page it', () => {
  // [bank, string, wrap = viewW - 0x28, size, lines]
  const sites = [[47, 12, 284, 13, 1], [47, 13, 284, 18, 1], [163, 0, 284, 12, 1], [163, 1, 284, 61, 2], [348, 10, 320, 30, 2]];
  for (const [bank, id, wrap, size, lines] of sites) {
    const st = createTextBox();
    initTextBox(st);
    openPlate(st, { bytes: bytesOf(bank, id), id, view: viewOf(bank) });
    assert.deepEqual([st.wrap, st.size, st.plen, st.cur, st.lines], [wrap, size, size, size, lines], `bank ${bank} string ${id}`);
    assert.equal(keyPressedInTextBox(st), 'wait', `bank ${bank} string ${id}: the last page swallows the OK`);
  }
});

test('dialoguepaint: maxLinesForOp(0x4d) is 5 and openDialogueBox(op 0x4d) is the plate', () => {
  assert.equal(maxLinesForOp(0x4d), 5);
  const { st } = openDialogueBox({ bytes: bytesOf(163, 1), op: 0x4d, mode: 2, map: { w: 324, h: 240 } });
  assert.deepEqual(cells(st), { f328: 1, id: 0, mode: 2, maxLines: 5, wrap: 284, size: 61, cur: 61, plen: 61, full: 1, lines: 2, start: 0 });
});

test('boot paints the plate where EventMgr::PostRender draws it (unicorn: DrawSDKString(180, 107, 284, 0..61, centred)), under the palette tone, never under the skip flag', async () => {
  const realImageData = globalThis.ImageData;
  globalThis.ImageData = class {
    constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  };
  try {
    const log = [];
    const fakeCtx = {
      get globalAlpha() { return 1; },
      set globalAlpha(_) {},
      set fillStyle(_) {},
      set strokeStyle(_) {},
      fillRect: (x, y, w, h) => { if (w === 1 && h === 1) log.push(['px', x, y]); },
      strokeRect: () => {},
      fillText: () => {},
      putImageData: () => { log.push(['put']); },
      getImageData: (x, y, w, h) => { log.push(['get']); return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
    };
    const canvas = { width: 0, height: 0, getContext: () => fakeCtx };
    const boot = await createRoP4Boot({ fetchJson, canvas });
    await boot.drainOpening();
    const s = boot.session;
    assert.equal(boot.currentSceneId, 163);
    assert.equal(s.plate4, null, 'the opening raised its plate and op76 closed it');
    let report = await boot.paintSceneFrame({});
    assert.equal(report.plate, null, 'no plate up: none drawn');
    const hexOf = (id) => s.mapsById.get(163).strings.entries.find((e) => e.id === id).hex;
    s.plate4 = { textId: 1, hex: hexOf(1), mapId: 163 };
    log.length = 0;
    report = await boot.paintSceneFrame({});
    assert.equal(report.plate.painted, true);
    assert.deepEqual(report.plate.placement, { x: 180, y: 107, w: 284, i4: 1, flag: 0 });
    assert.deepEqual([report.plate.start, report.plate.end, report.plate.wrap, report.plate.maxLines], [0, 61, 284, 5]);
    assert.deepEqual(report.plate.lineYs, [107, 123]);
    assert.equal(report.plate.bar, null, 'no black bar');
    const px = log.filter((e) => e[0] === 'px');
    assert.ok(report.plate.glyphs > 0 && px.length > 0, 'the MX glyphs are painted');
    assert.ok(px.every(([, x, y]) => x >= 18 && x < 342 && y >= 107 && y < 107 + 2 * 16), 'inside the room view, on the two lines');
    // string 0: one line
    s.plate4 = { textId: 0, hex: hexOf(0), mapId: 163 };
    report = await boot.paintSceneFrame({});
    assert.deepEqual([report.plate.placement.y, report.plate.end, report.plate.lineYs], [115, 12, [115]]);
    // the palette tone is read back and drawn over the plate (PostRender @0x8a55c after DrawText @0x8a688)
    s.game.evtFx4.w8(EVTFX4.P_ON, 1);
    log.length = 0;
    report = await boot.paintSceneFrame({});
    s.game.evtFx4.w8(EVTFX4.P_ON, 0);
    const lastPx = log.map((e) => e[0]).lastIndexOf('px');
    const firstGet = log.map((e) => e[0]).indexOf('get');
    assert.ok(lastPx >= 0 && firstGet > lastPx, 'the tone pass reads the frame back after the plate glyphs');
    // the skip flag: PostRender draws nothing (@0x8a488-0x8a490)
    s.skipping = true;
    report = await boot.paintSceneFrame({});
    assert.equal(report.plate, null);
    s.skipping = false;
    s.plate4 = null;
  } finally {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  }
});
