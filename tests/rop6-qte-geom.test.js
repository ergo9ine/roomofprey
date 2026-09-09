/** P6-AS step-5 H-BA1 proofs: the QTE geometry reaches the model
 *  (BA-qte §8, AV7-confirmed well-formed — adapted to the committed
 *  spec+geom shape: surfaceW AND surfaceH ride the live surface — the
 *  model nulls unless BOTH resolve — and widgetH is a live NUMBER
 *  getter mirroring radius, 2*radius: the model takes typeof number
 *  only. Rush 5131 / release 3103 / timing 5133 / tab 3102 are all
 *  minimal [1,X,2] verdict blocks. No new reads: surface dims and the
 *  radius map are values the loop already holds.)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP6Boot, createRoP6PlayLoop } from '../src/game/rop6/boot.js';
import { roP6QteFillRate, roP6QteTimingScalars } from '../src/render/rop6/qte.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };

async function bootLoop() {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  return { b, loop: createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE }) };
}
function park(loop, id) {
  loop.startBlock(id);
  let r = null;
  for (let i = 0; i < 30; i += 1) {
    r = loop.tick();
    if (r.status === 'seam') break;
  }
  assert.equal(r.status, 'seam', `block ${id} parks a verdict (${r.status})`);
  assert.ok(loop.waits().includes('qte'), `block ${id} waits qte`);
}
function qteState(loop, ticks = 5) {
  for (let i = 0; i < ticks; i += 1) loop.tick();
  return loop.verdictState().qte.state;
}

test('qte-geom: timing resolves its window from surfaceW+surfaceH (scale 100)', async () => {
  const { loop } = await bootLoop();
  park(loop, 5133); // op137 step=30 start=300 span=400
  const st = qteState(loop);
  assert.equal(st.scale, 100, 'letterboxed 1280 frame -> scale 100');
  assert.deepEqual(st.window, { bound: 1000, step: 30, start: 300, span: 400 }, 'roP6QteTimingScalars(30,300,400,100)');
  assert.deepEqual(st.window, roP6QteTimingScalars(30, 300, 400, 100), 'matches the committed scalar map');
});

test('qte-geom: rush resolves its rate from the live widgetH (288 -> 28.8/div)', async () => {
  const { loop } = await bootLoop();
  park(loop, 5131); // op135 rateDiv = max(10,1)
  assert.equal((await loop.qteWidgets).rush, 144, 'staged set-28 img0 lands 144 (real bytes)');
  const st = qteState(loop);
  assert.equal(st.scale, 100, 'scale resolves');
  assert.equal(st.rate, 28.799999237060547, 'f32(288/10) — widgetH 288 = 2*144 reached the model');
  assert.equal(st.rate, roP6QteFillRate(288, 10, 100), 'matches roP6QteFillRate(288,10,100)');
});

test('qte-geom: rush without widget bytes freezes (rate null, never judged, never timed out)', async () => {
  const { b, loop } = await bootLoop();
  b.assets = null; // no transport: the radius never lands (the P6-U zero-read shape)
  park(loop, 5131);
  assert.equal(await loop.qteWidgets, false, 'no loads started');
  const st = qteState(loop);
  assert.equal(st.scale, 100, 'scale still resolves (surface-held)');
  // [p6-QX2 MF1] OLD -> NEW: the unresolved widget used to read `rate 0` (a NUMBER that ran APPEAR + CURRENT into
  // a LOSE the player never earned — V-QX MF1); the device loads the widget synchronously in the element ctor
  // (LoadImgSet @0x1f44bc from Rush C1 @0x1f8af4), so the port now reads rate null and FREEZES until the bytes land.
  assert.equal(st.rate, null, 'no widgetH, no rate (nothing runs on a 0 rate anymore)');
  assert.ok(st.frozen > 0, `frozen frames counted (${st.frozen})`);
  assert.equal(st.elName, 'appear', 'APPEAR never advances without the widget');
  assert.equal(st.verdict, 0, 'nothing judged, nothing timed out (trap #4)');
});

test('qte-geom: release resolves its rate (288 -> 9.6/div)', async () => {
  const { loop } = await bootLoop();
  park(loop, 3103); // op136 rateDiv = max(30,1) (the 3103 wall)
  const got = await loop.qteWidgets;
  assert.equal(got.release, 144, 'staged set-27 img0 lands 144');
  const st = qteState(loop);
  assert.equal(st.scale, 100, 'scale resolves');
  assert.equal(st.rate, 9.600000381469727, 'f32(288/30)');
  assert.equal(st.rate, roP6QteFillRate(288, 30, 100), 'matches roP6QteFillRate(288,30,100)');
});

test('qte-geom: tab judges on the baked radius with zero reads (geom untouched)', async () => {
  const { loop } = await bootLoop();
  park(loop, 3102); // op141 tab (x 50%, y 60%, win 16)
  assert.equal(await loop.qteWidgets, false, 'tab starts no transport read (baked 75)');
  const before = qteState(loop);
  assert.equal(before.scale, null, 'tab resolves no scale (no rateOf/windowOf call — model design)');
  assert.equal(before.rate, null, 'tab resolves no rate');
  // [p6-QT] THEATER rule (QT1-tabrush.md): the ring is NOT at the surface centre — it sits at
  // (trunc(x*W/100), trunc(y*H/100)) of the 1280x768 view (op141 x 50, y 60 -> 640,460), takes touches only in
  // CURRENT (APPEAR, sprite set 29 motion 0, runs 11 frames: Base::__UpdateProc_Appear @0x1f7cd0) and judges
  // on the baked radius 75 (@0x1f8148) — still zero reads: the view is a constant, the radius is baked.
  const ringOf = () => loop.verdictState().qte.plan.find((o) => o.op === 'sprite');
  for (let i = 0; i < 60 && ringOf().state !== 'current'; i += 1) loop.tick();
  const ring = ringOf();
  assert.equal(ring.state, 'current', 'the ring left APPEAR');
  assert.deepEqual([ring.x, ring.y, ring.radius], [640, 460, 75], 'x 50% / y 60% of 1280x768; baked radius 75');
  // the old surface-centre press (640,384) is 76 from the ring centre: outside r 75, so it is judged and costs nothing
  loop.qteTouch('press', 640, 384);
  loop.tick();
  const missed = loop.verdictState().qte.state;
  assert.equal(missed.taps, 1, 'the press was judged');
  assert.equal(missed.outside, 1, '76 > 75: it hit no ring');
  assert.equal(missed.verdict, 0, 'nothing is lost by an outside press and nothing wins by itself (trap #4)');
  assert.equal(ringOf().state, 'current', 'the ring is still waiting');
  loop.qteTouch('press', ring.x, ring.y); // the published centre: dist 0 <= 75
  let r = null;
  for (let i = 0; i < 60; i += 1) {
    r = loop.tick();
    if (r.status === 'done' || r.status === 'refused') break;
  }
  assert.equal(r.status, 'done', `a press on the ring wins (${r.status})`);
  assert.equal(loop.block, 16, 'win scp 16 fires');
  assert.equal(loop.verdictState().qte, null, 'verdict consumed');
});
