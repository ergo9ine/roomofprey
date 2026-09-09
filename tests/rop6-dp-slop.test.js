/** [p6-DP] PH-19 — the host-side touch slop (src/ui/rop6/slop.js) is pure and
 * never overrides a faithful hit. Geometry below is the REAL pack-6 data the
 * production lanes publish: the block-3010 choice rows
 * (rop6ChoiceHits=row0:-639,175,1351,85;row1:-639,297,1351,85), the frontier
 * HUD twins (_pnlTMenuBut 0,0,119,120 / _pnlTItemTogOff 0,125,65,77) and the
 * keypad cell size (132x100), at the portrait phone scale (390x234 CSS for
 * 1280x768 design) and the landscape one (650x390).
 *
 * [P6-C03] the choice route no longer consults the slop (CHOICE-04); the 3010
 * rows remain a pure geometry fixture. The section at the end pins the select's
 * player lane (P6-B009, the batch that owns this file).
 *
 * Suite by name: node --test tests/rop6-dp-slop.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ROP6_SLOP_MIN_CSS,
  ROP6_SLOP_MAX_CSS,
  roP6InRect,
  roP6SlopMargins,
  roP6SlopDistance,
  roP6SlopInside,
  roP6SlopTarget,
} from '../src/ui/rop6/slop.js';
import { createRoP6Boot, createRoP6PlayLoop, ROP6_SELECT_MOTION_TICKS, roP6SelectRowArt } from '../src/game/rop6/boot.js'; // [P6-C03]
import { ROP6_VM_SELECT_SFX } from '../src/game/rop6/vm.js'; // [P6-C03]
import { parseRoP6Form } from '../src/ui/rop6/forms.js'; // [P6-C03] T5, T8
import { roP6ChoiceRows, roP6HitChoice } from '../src/ui/rop6/dialogue.js'; // [P6-C03] T8
import { rop6UiFormElements } from '../src/ui/rop6/binder.js'; // [P6-C03] T5
import { roP6SpriteSlots7 } from '../src/render/rop6/spritestate.js'; // [P6-C03] T5
import { parseRoP6SpriteSet } from '../src/render/rop6/sprite.js'; // [P6-C03] T5
import { hudTimerOps } from '../src/render/rop6/hud-paint.js'; // [P6-C03 / A-02]

const PORTRAIT = { sx: 390 / 1280, sy: 234 / 768 };
const LANDSCAPE = { sx: 650 / 1280, sy: 390 / 768 };
const DESKTOP = { sx: 1, sy: 1 };
const ROWS = [
  { index: 0, rect: { x: -639, y: 175, w: 1351, h: 85 } },
  { index: 1, rect: { x: -639, y: 297, w: 1351, h: 85 } },
];
const MENU_BUT = { name: '_pnlTMenuBut', rect: { x: 0, y: 0, w: 119, h: 120 } };
const ITEM_TOG = { name: '_pnlTItemTogOff', rect: { x: 0, y: 125, w: 65, h: 77 } };

test('the effective target is 44 CSS px, growth capped at 22 CSS px per side', () => {
  assert.equal(ROP6_SLOP_MIN_CSS, 44);
  assert.equal(ROP6_SLOP_MAX_CSS, 22);
  // ItemTogOff 65x77 design = 19.8x23.5 CSS in portrait -> grows 12.1 x 10.3 CSS px.
  const m = roP6SlopMargins(ITEM_TOG.rect, PORTRAIT);
  assert.ok(Math.abs(m.mx - (44 - 65 * PORTRAIT.sx) / 2) < 1e-9 && Math.abs(m.my - (44 - 77 * PORTRAIT.sy) / 2) < 1e-9);
  // A choice row is 412 CSS px wide: no horizontal growth; 25.9 CSS px tall: grows 9.05 px.
  const r = roP6SlopMargins(ROWS[0].rect, PORTRAIT);
  assert.equal(r.mx, 0);
  assert.ok(r.my > 9 && r.my < 9.1);
  // A zero-size rect is capped at 22, a big rect never grows.
  assert.deepEqual(roP6SlopMargins({ x: 0, y: 0, w: 0, h: 0 }, PORTRAIT), { mx: 22, my: 22 });
  assert.deepEqual(roP6SlopMargins({ x: 0, y: 0, w: 1280, h: 768 }, PORTRAIT), { mx: 0, my: 0 });
  // Landscape halves the problem; at desktop scale the HUD twins need nothing.
  assert.ok(roP6SlopMargins(ITEM_TOG.rect, LANDSCAPE).mx < m.mx);
  assert.deepEqual(roP6SlopMargins(ITEM_TOG.rect, DESKTOP), { mx: 0, my: 0 });
});

test('a faithful hit is NEVER moved (inside any target -> null)', () => {
  for (const [x, y] of [[36, 217], [700, 300], [-639, 175], [711, 259]]) {
    assert.equal(roP6InRect(ROWS[x === 700 ? 1 : 0].rect, x, y) || roP6InRect(ROWS[1].rect, x, y), true, `(${x},${y}) is inside a row`);
    assert.equal(roP6SlopTarget({ x, y }, ROWS, PORTRAIT), null, `(${x},${y}) keeps its faithful row`);
  }
  assert.equal(roP6SlopTarget({ x: 60, y: 60 }, [MENU_BUT, ITEM_TOG], PORTRAIT), null);
  assert.equal(roP6SlopTarget({ x: 64, y: 201 }, [MENU_BUT, ITEM_TOG], PORTRAIT), null, 'the last row/col of a rect is inside');
});

test('a miss in the 37-unit gap between two choice rows resolves to the NEAREST row', () => {
  // Gap rows y = 260..296. 262 is 3 units under row 0; 294 is 3 units above row 1.
  const a = roP6SlopTarget({ x: 100, y: 262 }, ROWS, PORTRAIT);
  assert.equal(a.target.index, 0);
  assert.deepEqual([a.x, a.y], [100, 259], 'moves to the nearest point INSIDE row 0');
  const b = roP6SlopTarget({ x: 100, y: 294 }, ROWS, PORTRAIT);
  assert.equal(b.target.index, 1);
  assert.deepEqual([b.x, b.y], [100, 297]);
  // Equidistant (y=278: 19 units from row 0's last row 259 and from row 1's 297): list order keeps row 0.
  assert.equal(roP6SlopTarget({ x: 100, y: 278 }, ROWS, PORTRAIT).target.index, 0);
  // Beyond the grown box (9.05 CSS = 29.7 design units above row 0) -> no slop.
  assert.equal(roP6SlopTarget({ x: 100, y: 175 - 31 }, ROWS, PORTRAIT), null);
  assert.equal(roP6SlopTarget({ x: 100, y: 175 - 29 }, ROWS, PORTRAIT).target.index, 0);
  // A miss to the RIGHT of the touch band (x >= 712) never grows sideways (row is 412 CSS wide).
  assert.equal(roP6SlopTarget({ x: 720, y: 200 }, ROWS, PORTRAIT), null);
});

test('HUD twins: a near-miss under the item toggle lands in it, a far miss does not', () => {
  // 5 design units right of the toggle (x=70), inside its y span.
  const p = roP6SlopTarget({ x: 70, y: 150 }, [MENU_BUT, ITEM_TOG], PORTRAIT);
  assert.equal(p.target.name, '_pnlTItemTogOff');
  assert.deepEqual([p.x, p.y], [64, 150]);
  assert.ok(roP6InRect(ITEM_TOG.rect, p.x, p.y));
  // 12.1 CSS px of growth = 39.7 design units: x=104 is 40 units right of the last column (64).
  assert.equal(roP6SlopTarget({ x: 105, y: 150 }, [MENU_BUT, ITEM_TOG], PORTRAIT), null);
  // The same near-miss at desktop scale is a plain miss (targets already >= 44 px).
  assert.equal(roP6SlopTarget({ x: 70, y: 150 }, [MENU_BUT, ITEM_TOG], DESKTOP), null);
});

test('accept() vetoes a point the router would not resolve; the centre and the next target are tried', () => {
  const tried = [];
  const veto = roP6SlopTarget({ x: 70, y: 150 }, [MENU_BUT, ITEM_TOG], PORTRAIT, {
    accept: (t, x, y) => { tried.push(`${t.name}@${x},${y}`); return x === 33 && y === 164; },
  });
  // centre of {0,125,65,77} = (32.5, 163.5) -> Math.round -> (33, 164)
  assert.deepEqual(tried, ['_pnlTItemTogOff@64,150', '_pnlTItemTogOff@33,164'], 'nearest point first, then the centre');
  assert.deepEqual([veto.x, veto.y], [33, 164]);
  assert.equal(roP6SlopTarget({ x: 70, y: 150 }, [MENU_BUT, ITEM_TOG], PORTRAIT, { accept: () => false }), null);
});

test('pure helpers: distances, inside points, bad input', () => {
  assert.deepEqual(roP6SlopDistance({ x: 10, y: 10, w: 10, h: 10 }, 15, 15, DESKTOP), { dxCss: 0, dyCss: 0, dist: 0 });
  assert.equal(roP6SlopDistance({ x: 10, y: 10, w: 10, h: 10 }, 22, 10, DESKTOP).dxCss, 3, 'last column is x+w-1');
  assert.deepEqual(roP6SlopInside({ x: 10, y: 10, w: 10, h: 10 }, -5, 99), { x: 10, y: 19 });
  assert.equal(roP6SlopInside({ x: 10, y: 10, w: 0, h: 10 }, 0, 0), null);
  assert.equal(roP6SlopTarget(null, ROWS, PORTRAIT), null);
  assert.equal(roP6SlopTarget({ x: 1, y: 1 }, ROWS, { sx: 0, sy: 1 }), null);
  assert.equal(roP6SlopTarget({ x: 1, y: 1 }, null, PORTRAIT), null);
  assert.equal(roP6SlopTarget({ x: NaN, y: 1 }, ROWS, PORTRAIT), null);
});

// ===========================================================================
// [P6-C03] the select's player lane (P6-B009): release -> highlight/confirm ->
// TalkBack fire, the slot-0 timer gate, misses, and the row-art plan.
// ===========================================================================
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const SURFACE6 = { width: 1280, height: 768 };
const fetchJson6 = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes6 = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
async function c03Loop() {
  const b = await createRoP6Boot({ fetchJson: fetchJson6, fetchBytes: fetchBytes6, surface: SURFACE6 });
  return createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE6 });
}
function c03Park(loop, block) {
  loop.startBlock(block);
  for (let i = 0; i < 4000; i += 1) {
    const r = loop.tick();
    const w = r.waits || loop.waits();
    if (w.includes('choice')) return;
    assert.ok(!['done', 'refused', 'seam'].includes(r.status), `block ${block} stopped (${r.status}) before its choice`);
    if (w.includes('text')) loop.advanceText();
    if (w.includes('itempop')) loop.closePopup();
    if (w.includes('printpopup')) loop.resolvePrintPopup();
  }
  assert.fail(`block ${block} never parked on its choice`);
}
const c03Sel = (loop) => loop.crossState().path.filter((x) => /^select-(answer|timeout):/.test(x));

test('[P6-C03] T1 — 3010 untimed: release 1 highlights, release 2 confirms, the fire lands 24 loop frames later', async () => {
  const loop = await c03Loop();
  c03Park(loop, 3010);
  const ch0 = loop.published.choice;
  assert.deepEqual([ch0.highlighted, ch0.confirmLocked], [-1, false], 'untimed select opens unhighlighted');
  const r1 = loop.releaseChoiceRow(1);
  assert.deepEqual([r1.verb, r1.leg, r1.sfx, r1.highlighted, r1.prevHighlighted, r1.waits],
    ['choice-highlight:1', 'highlight', ROP6_VM_SELECT_SFX.highlight, 1, -1, ['choice']]);
  assert.equal(loop.choiceClose(), null, 'a highlight starts no close');
  for (let i = 0; i < 40; i += 1) loop.tick();
  assert.deepEqual(loop.waits(), ['choice'], 'a highlight never fires');
  assert.deepEqual(c03Sel(loop), [], 'no branch after 40 highlight frames');
  const V = loop.frame;
  const r2 = loop.releaseChoiceRow(1);
  assert.deepEqual([r2.verb, r2.leg, r2.sfx, r2.highlighted], ['choice-confirm:1', 'confirm', ROP6_VM_SELECT_SFX.confirm, 1]);
  assert.deepEqual(loop.choiceClose(), { row: 1, verbFrame: V, closeMotAt: V + 15, fireAt: V + 24 });
  const r3 = loop.releaseChoiceRow(0);
  assert.deepEqual([r3.verb, r3.leg, r3.sfx, r3.highlighted], ['choice-confirm-locked', null, null, 1], 'a locked select refuses silently');
  for (let i = 0; i < 23; i += 1) {
    loop.tick();
    assert.deepEqual(loop.waits(), ['choice'], `still parked at frame ${loop.frame}`);
    assert.deepEqual(c03Sel(loop), [], `no fire before V+24 (frame ${loop.frame})`);
    assert.deepEqual([loop.published.choice.highlighted, loop.published.choice.confirmLocked], [1, true]);
  }
  loop.tick();
  assert.equal(loop.frame, V + 24, 'the fire is the UI pass at V+24');
  assert.deepEqual(c03Sel(loop), ['select-answer:3012']);
  assert.deepEqual(loop.waits(), []);
  assert.deepEqual(loop.lastSelectClose(), { row: 1, verbFrame: V, closeMotAt: V + 15, fireAt: V + 24, end: 'fired', frame: V + 24 });
  assert.equal(loop.choiceClose(), null);
  assert.equal(loop.crossState().unattended, 1, 'a player release ends the unattended chain');
});

test('[P6-C03] T2 — timed 39004 opens on row 0: one release confirms; another row highlights first', async () => {
  const loop = await c03Loop();
  c03Park(loop, 39004);
  const ch = loop.published.choice;
  assert.deepEqual([ch.seconds, ch.highlighted], [10, 0], 'timed select pre-highlights row 0 (@0x1b4e32)');
  const r = loop.releaseChoiceRow(0);
  assert.deepEqual([r.verb, r.leg, r.sfx], ['choice-confirm:0', 'confirm', 'select_second_select']);
  for (let i = 0; i < 24; i += 1) loop.tick();
  assert.deepEqual(c03Sel(loop), ['select-answer:39006']);

  const loop2 = await c03Loop();
  c03Park(loop2, 39004);
  const r1 = loop2.releaseChoiceRow(1);
  assert.deepEqual([r1.verb, r1.leg, r1.prevHighlighted], ['choice-highlight:1', 'highlight', 0]);
  const r2 = loop2.releaseChoiceRow(1);
  assert.equal(r2.verb, 'choice-confirm:1');
  for (let i = 0; i < 24; i += 1) loop2.tick();
  assert.deepEqual(c03Sel(loop2), ['select-answer:39007']);
});

test('[P6-C03] T3 — Sel3 row 2 is real; Sel2 row 2 refuses (25033)', async () => {
  const loop = await c03Loop();
  c03Park(loop, 45034);
  assert.equal(loop.published.choice.rowCount, 3, '45034 mounts the 3-row Sel3');
  assert.equal(loop.releaseChoiceRow(2).verb, 'choice-highlight:2');
  assert.equal(loop.releaseChoiceRow(2).verb, 'choice-confirm:2');
  for (let i = 0; i < 24; i += 1) loop.tick();
  assert.deepEqual(c03Sel(loop), ['select-answer:35']);

  const loop2 = await c03Loop();
  c03Park(loop2, 25033);
  const bad = loop2.releaseChoiceRow(2);
  assert.deepEqual([bad.verb, bad.leg, bad.sfx], ['bad-choice:2:of2', null, null], 'the dropped Sel2 third answer is unreachable');
  assert.equal(loop2.published.choice.highlighted, -1, 'a bad row changes nothing');
});

test('[P6-C03] T4 — the slot-0 expiry beats the close only before SetCloseMot (V+15)', async () => {
  const control = await c03Loop();
  c03Park(control, 39004);
  const P = control.frame;
  let E = null;
  for (let i = 0; i < 1200 && E === null; i += 1) { control.tick(); if (c03Sel(control).length) E = control.frame - P; }
  assert.ok(E !== null, 'the control select expires on its own');
  assert.deepEqual(c03Sel(control), ['select-timeout:39005'], 'the natural expiry fires the default branch');

  const race = async (back) => {
    const loop = await c03Loop();
    c03Park(loop, 39004);
    const p2 = loop.frame;
    for (let i = 0; i < E - back; i += 1) loop.tick();
    const V = loop.frame;
    assert.equal(V, p2 + E - back);
    assert.equal(loop.releaseChoiceRow(0).leg, 'confirm');
    let cross = null;
    let at = null;
    for (let i = 0; i < 1200 && !cross; i += 1) { loop.tick(); const s = c03Sel(loop); if (s.length) { cross = s; at = loop.frame; } }
    return { cross, delta: at - V, close: loop.lastSelectClose() };
  };
  const r14 = await race(14);
  assert.deepEqual(r14.cross, ['select-timeout:39005'], 'an expiry at V+14 wins over the close');
  assert.equal(r14.delta, 14);
  assert.equal(r14.close.end, 'timeout');
  const r15 = await race(15);
  assert.deepEqual(r15.cross, ['select-answer:39006'], 'at V+15 the timer is hidden: the close fires');
  assert.equal(r15.delta, 24, 'the fire still lands at V+24');
  assert.equal(r15.close.end, 'fired');

  // [P6-C03 / A-02] SetCloseMot hides slot 0 at V+15 (closeMotAt): published timerState reflects the hide and hudTimerOps emits no gauge
  const traceLoop = await c03Loop();
  c03Park(traceLoop, 39004);
  traceLoop.releaseChoiceRow(0);
  for (let delta = 0; delta < 24; delta += 1) {
    const s0 = traceLoop.timerState().slots[0];
    const ops = hudTimerOps(traceLoop.timerState().slots).filter((op) => op.t === 'timer-gauge' || op.panel === '_evSelectTimer');
    if (delta < 15) {
      assert.equal(s0.show, true, `delta ${delta} timer show is true`);
      assert.equal(s0.on, true, `delta ${delta} timer on is true`);
      assert.ok(ops.length > 0, `delta ${delta} timer paints`);
    } else {
      assert.equal(s0.show, false, `delta ${delta} timer show is false (SetCloseMot hidden)`);
      assert.equal(s0.on, false, `delta ${delta} timer on is false`);
      assert.equal(ops.length, 0, `delta ${delta} emits no timer ops`);
    }
    traceLoop.tick();
  }
});

test('[P6-C03] T5 — ROP6_SELECT_MOTION_TICKS are the shipped lengths', () => {
  const info = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'gameui.png', '0.bin')));
  const read = (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
  const ticks = (set, data) => {
    const parsed = parseRoP6SpriteSet(read(`blobs/sprite.png/1_${set}.bin`), set);
    return parsed.spriteDatas[data].cuts.reduce((a, c) => a + (c.duration ?? 0) + 1, 0);
  };
  for (const [blobIdx, formId, offs] of [[3, 4, { tb: 108, ans: [248, 412], sans: [296, 460] }], [4, 5, { tb: 112, ans: [252, 416, 580], sans: [300, 464, 628] }]]) {
    const bytes = read(`blobs/gameui.png/1_${blobIdx}.bin`);
    const form = parseRoP6Form(bytes, { formIndex: blobIdx });
    const els = rop6UiFormElements(bytes, info, form);
    const names = new Set(els.map((e) => e.name));
    assert.ok(names.has('_sgTalkBack'), `form ${formId} names _sgTalkBack`);
    const slots = (off) => roP6SpriteSlots7(bytes, off);
    assert.deepEqual(slots(offs.tb)[2], { set: 4, data: 2 });
    assert.equal(ticks(4, 2), 9, 'TalkBack state 2 = 9 ticks');
    offs.ans.forEach((off, i) => {
      assert.ok(names.has(`_sgAns${i}`), `form ${formId} names _sgAns${i}`);
      assert.deepEqual(slots(off)[2], { set: 9, data: 2 });
      assert.equal(ticks(9, 2), 15, `Ans${i} state 2 = 15 ticks`);
    });
    offs.sans.forEach((off, i) => {
      assert.ok(names.has(`_sgSAns${i}`), `form ${formId} names _sgSAns${i}`);
      assert.deepEqual(slots(off)[0], { set: 9, data: 4 });
      assert.deepEqual(slots(off)[2], { set: 9, data: 5 });
      assert.equal(ticks(9, 4), 10, `SAns${i} state 0 = 10 ticks`);
      assert.equal(ticks(9, 5), 18, `SAns${i} state 2 = 18 ticks`);
    });
  }
  assert.deepEqual(ROP6_SELECT_MOTION_TICKS, { ANS_OUT: 15, SANS_IN: 10, SANS_OUT: 18, TALKBACK_OUT: 9, CONFIRM_FADE: 10 });
});

test('[P6-C03] T6 — CHOICE-04 host route (source guard)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.equal(src.includes('rop6DpChoiceSlop'), false, 'the choice slop is gone');
  assert.ok(src.includes("else if (w.includes('choice')) rop6PpAnswerChoiceAt(dp.x, dp.y);"), 'the router passes the faithful point');
  const start = src.indexOf('const rop6PpAnswerChoiceAt = ');
  const end = src.indexOf('\n    };\n', start);
  assert.ok(start >= 0 && end > start, 'the release handler is found');
  const body = src.slice(start, end);
  assert.ok(body.includes('play.releaseChoiceRow(idx)'), 'the handler releases through the player lane');
  assert.equal(/\banswerChoice\(/.test(body), false, 'the handler never calls the driver composite');
  assert.equal(body.includes('idx == null ? 0'), false, 'a miss never maps to row 0');
});

test('[P6-C03] T7 — roP6SelectRowArt follows ChangeAnsMot\'s swap and the close', () => {
  const ser = (p) => p.map((r) => (r.sprite ? `${r.row}:${r.sprite}:${r.state}:${r.tick}:${r.alpha}:${r.ink}` : `${r.row}:hidden`)).join(';');
  const art = (o) => ser(roP6SelectRowArt(o));
  assert.equal(art({ rowCount: 2, highlighted: -1, ctick: 37 }), '0:ans:1:37:100:normal;1:ans:1:37:100:normal');
  assert.equal(art({ rowCount: 2, highlighted: 0, ctick: 12 }), '0:sans:1:12:100:selected;1:ans:1:12:100:normal');
  const e1 = { sansRow: 1, sansAt: 100, ansAt: {} };
  assert.equal(art({ rowCount: 2, highlighted: 1, ctick: 99, frame: 100, epoch: e1 }), '0:ans:1:99:100:normal;1:sans:0:0:100:selected');
  assert.equal(art({ rowCount: 2, highlighted: 1, ctick: 99, frame: 109, epoch: e1 }), '0:ans:1:99:100:normal;1:sans:0:9:100:selected');
  assert.equal(art({ rowCount: 2, highlighted: 1, ctick: 99, frame: 110, epoch: e1 }), '0:ans:1:99:100:normal;1:sans:1:0:100:selected');
  assert.equal(art({ rowCount: 2, highlighted: 1, ctick: 99, frame: 111, epoch: e1 }), '0:ans:1:99:100:normal;1:sans:1:1:100:selected');
  const e2 = { sansRow: 0, sansAt: 200, ansAt: { 1: 200 } };
  assert.equal(art({ rowCount: 2, highlighted: 0, frame: 203, epoch: e2 }), '0:sans:0:3:100:selected;1:ans:1:3:100:normal');
  const close = { row: 1, verbFrame: 300 };
  assert.equal(art({ rowCount: 2, highlighted: 1, close, frame: 300 }), '0:ans:2:0:100:normal;1:sans:2:0:100:selected');
  assert.equal(art({ rowCount: 2, highlighted: 1, close, frame: 301 }), '0:ans:2:1:90:normal;1:sans:2:1:90:selected');
  assert.equal(art({ rowCount: 2, highlighted: 1, close, frame: 309 }), '0:ans:2:9:10:normal;1:sans:2:9:10:selected');
  assert.equal(art({ rowCount: 2, highlighted: 1, close, frame: 310 }), '0:ans:2:10:0:normal;1:sans:2:10:0:selected');
  assert.equal(art({ rowCount: 2, highlighted: 1, close, frame: 314 }), '0:ans:2:14:0:normal;1:sans:2:14:0:selected');
  assert.equal(art({ rowCount: 2, highlighted: 1, close, frame: 315 }), '0:hidden;1:sans:2:15:0:selected');
  assert.equal(art({ rowCount: 2, highlighted: 1, close, frame: 317 }), '0:hidden;1:sans:2:17:0:selected');
  assert.equal(art({ rowCount: 2, highlighted: 1, close, frame: 318 }), '0:hidden;1:hidden');
  assert.equal(art({ rowCount: 3, highlighted: 2, close: { row: 2, verbFrame: 0 }, frame: 16 }), '0:hidden;1:hidden;2:sans:2:16:0:selected');
});

test('[P6-C03] T8 — CHOICE-04 misses: the anchored _pnlTAns rows hit half-open; the gap, the edges and the corner capture nothing', () => {
  // cflUiElement::BeenHit (T @0x247d64): `cmp x0,x; bgt miss` @0x247d8e-90, `x0+w; cmp x,..; bge miss`
  // @0x247d94-98; `cmp y0,y; bgt miss` @0x247d9e-a0, `y0+h; cmp y,..; ite ge -> 0` @0x247da4-ac — so
  // x0 <= x < x0+w and y0 <= y < y0+h. A DOWN that hits no row captures nothing (cflUi::
  // ProcessInputEvent_Touch @0x23df7c -> @0x23dfde-e4), so its UP (no captured element: `cmp r6,#0; beq`
  // @0x23ded4-d6) reaches no ChangeAnsMot — the host's roP6HitChoice null answers nothing.
  const rowsOf = (blob) => {
    const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'gameui.png', `1_${blob}.bin`)));
    return roP6ChoiceRows(parseRoP6Form(bytes, { formIndex: blob }), { formBytes: bytes });
  };
  const sel2 = rowsOf(3);
  assert.equal(sel2.map((r) => `row${r.index}:${r.rect.x},${r.rect.y},${r.rect.w},${r.rect.h}`).join(';'), 'row0:0,175,1350,85;row1:0,296,1350,85', 'Sel2 (form 4) anchored rows');
  const hit2 = ([x, y]) => roP6HitChoice(sel2, x, y);
  assert.deepEqual([[640, 175], [640, 259], [640, 296], [640, 380], [0, 217], [1349, 217]].map(hit2), [0, 0, 1, 1, 0, 0], 'inside = the row');
  assert.deepEqual([[640, 260], [640, 278], [640, 295], [640, 381], [640, 174], [1350, 217], [50, 50], [640, 700]].map(hit2), [null, null, null, null, null, null, null, null], 'the gap (y 260..295), both half-open edges, the corner and the open screen are misses');
  const sel3 = rowsOf(4);
  assert.equal(sel3.map((r) => `row${r.index}:${r.rect.x},${r.rect.y},${r.rect.w},${r.rect.h}`).join(';'), 'row0:0,139,1350,85;row1:0,241,1350,85;row2:0,342,1350,85', 'Sel3 (form 5) anchored rows');
  assert.deepEqual([[640, 223], [640, 224], [640, 240], [640, 241], [640, 326], [640, 341], [640, 342], [640, 427]].map(([x, y]) => roP6HitChoice(sel3, x, y)), [0, null, null, 1, null, null, 2, null], 'Sel3: the gaps and the half-open edges miss');
});

test('[P6-C03 / A-01] T9 — CHOICE-04 DOWN capture contract (source guard)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.ok(src.includes('rop6ChoiceCapture'), 'app.js tracks choice DOWN capture');
  assert.ok(src.includes('validCapture'), 'app.js validates release-inside against DOWN capture');
  assert.ok(src.includes("canvas.addEventListener('pointercancel', onPointerCancel);"), 'pointercancel clears capture');
  assert.ok(src.includes("canvas.addEventListener('lostpointercapture', onPointerCancel);"), 'lostpointercapture clears capture');
});
