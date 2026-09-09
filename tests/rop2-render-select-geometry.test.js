/** RoP2 render-pack op64/65 SELECT BOX geometry contract: THE one frozen row
 *  table (box x/width, row height/pitch, per-row rects, inclusive hit zones,
 *  two-tap rule, close-fade tables, countdown presentation) — every number
 *  cited to assets/guest/libroomofprey2.arm32 (spec .analysis/rop2/spec-port/
 *  select.md). Consumers (ui/rop2/select, host) must import, never re-type. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ROP2_SELECT,
  rop2SelectGeometry,
  rop2SelectGeometryFromTexts,
  rop2SelectBackZones,
  selectRowAt,
  selectTapOutcome,
  selectBackZoneAt,
  rop2SelectTimerValue,
  describeRoP2SelectDraw,
  validateRoP2SelectAssets,
  paintRoP2SelectPlan,
} from '../src/render/rop2/select.js';
import { rope2LineCount } from '../src/render/rop2/text.js';
import { rop2AlphaPct, rop2AlphaFraction } from '../src/render/rop2/alpha-domains.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));

test('the frozen box table: x=(lcdW-161)>>1 (39 @240), w 161, wrap 147, gap 5, HEIGHT_HAN 11, rowH 16/line (0x3c714-0x3c7c8, 0x3a554-0x3a5a0, 0x2e6e4)', () => {
  const b = ROP2_SELECT.box;
  assert.equal(b.x(240), (240 - 161) >> 1); // 0x3c7c0
  assert.equal(b.x(240), 39);
  assert.equal(b.x(320), (320 - 161) >> 1, 'live lcdW: 79 on a 320-wide phone — the old bake froze 39');
  assert.equal(b.boxY(0, 34, 400), 146); // (400-74-34)>>1
  assert.equal(b.boxY(0, 34, 480), (480 - 74 - 34) >> 1, 'live lcdH in the boxY arm');
  assert.equal(b.w, 161);
  assert.equal(b.wrapWidth, 161 - 14); // 0x3a554 sub r7,sl,#0xe
  assert.equal(b.rowGap, 5); // 0x3dbd8
  assert.equal(b.heightHan, 11); // HF_Initialize via onStartApp 0x2e6e4
  assert.equal(b.lineHeight, 11 + 5);
  assert.equal(b.textInsetX, 7); // 0x3a610
  assert.equal(b.textInsetY, 3); // 0x3a614
  assert.equal(b.backdropColor, '#191817'); // literal 0x3dc90
  assert.equal(b.backdropAlphaPct, 80); // 0x3da60 mov ip,#0x50 (PERCENT, 0x33d14)
  assert.ok(Object.isFrozen(ROP2_SELECT) && Object.isFrozen(b));
});

test('op token/row counts + two-tap + back zones + row colours pinned (0x3c6ac/0x39ab8/0x61c64/0x3a6c8)', () => {
  assert.deepEqual({ ...ROP2_SELECT.ops[64] }, { tokens: 8, rows: 3 });
  assert.deepEqual({ ...ROP2_SELECT.ops[65] }, { tokens: 6, rows: 2 });
  assert.equal(ROP2_SELECT.twoTap.confirm, 'confirm');
  assert.equal(ROP2_SELECT.twoTap.move, 'move');
  assert.deepEqual(rop2SelectBackZones(240, 400).map((z) => [z.x, z.y, z.w, z.h]), [[0, 391, 240, 9], [190, 370, 50, 30]]);
  assert.deepEqual(rop2SelectBackZones(320, 480).map((z) => [z.x, z.y, z.w, z.h]), [[0, 471, 320, 9], [270, 450, 50, 30]], 'H-9 / W-50, H-30 against the LIVE device (0x61c64/0x61c94)');
  assert.deepEqual(
    { ...ROP2_SELECT.rowColors },
    {
      selectedBody: '#6d7867', selectedAltBody: '#202020', selectedEdges: '#deead3', unselectedBody: '#303125',
      textSelected: '#ffffff', textUnselected: '#5c5c5c', selectedAlphaPct: 100, unselectedAlphaPct: 80,
    },
  );
});

test('close-animation fade tables are byte-pinned (@0x85fcc, 0x3d918-0x3dc20)', () => {
  assert.deepEqual(Array.from(ROP2_SELECT.close.altFlags), [1, 0, 1, 0, 0, 0, 0]);
  assert.deepEqual(Array.from(ROP2_SELECT.close.selectedAlpha), [100, 100, 100, 100, 100, 50, 0]);
  assert.deepEqual(Array.from(ROP2_SELECT.close.unselectedAlpha), [80, 80, 80, 50, 0, 0, 0]);
  assert.equal(ROP2_SELECT.close.closeAt, 8); // cmp r2,#8 -> closeEvtPopup 0x39780
  assert.equal(ROP2_SELECT.close.timeoutStartsAt, 2); // expiry lands mid-draw: 1 -> 2 same frame
  assert.equal(ROP2_SELECT.close.everyOtherFrame, true); // 0x3dc00 tst r3,#1
});

test('2-row x 1-line geometry at showY 0: box (39,146), rows 146/167 h16, boxHDraw 47, backdrop (0,141,240,47), yBase 188 (0x3c7d4/0x3da0c)', () => {
  const g = rop2SelectGeometry({ lineCounts: [1, 1], showY: 0 });
  assert.equal(g.boxX, 39);
  assert.equal(g.contentH, 16 * 2 + 11 * 2 - 20, 'contentH formula 0x3c750');
  assert.equal(g.contentH, 34);
  assert.equal(g.boxY, 146); // (326-34)>>1
  assert.deepEqual(g.rows.map((r) => [r.x, r.y, r.w, r.h]), [[39, 146, 161, 16], [39, 167, 161, 16]]);
  assert.equal(g.boxHDraw, 47); // 16*2+5*2+5 — painted backdrop height
  assert.equal(g.yBase, 188); // boxY-5+boxHDraw — timer strip top
});

test('3-row mixed-line geometry + op-count validation (rows are the op64 shape)', () => {
  const g = rop2SelectGeometry({ lineCounts: [2, 1, 3], showY: 0 });
  assert.equal(g.rowCount, 3);
  assert.equal(g.totalLines, 6);
  assert.deepEqual(g.rows.map((r) => r.h), [32, 16, 48]);
  assert.deepEqual(g.rows.map((r) => r.y), [g.boxY, g.boxY + 37, g.boxY + 58]);
  assert.throws(() => rop2SelectGeometry({ lineCounts: [1], showY: 0 }), RangeError); // only op64/op65 exist
  assert.throws(() => rop2SelectGeometry({ lineCounts: [1, 1], showY: 0.5 }), RangeError);
});

test('row hit zones are inclusive on BOTH far edges and the 5 px gap hits nothing (0x39aa8 + 0x5ba4c)', () => {
  const g = rop2SelectGeometry({ lineCounts: [1, 1], showY: 0 });
  assert.equal(selectRowAt(39, 146, g), 0);
  assert.equal(selectRowAt(200, 162, g), 0, 'row 0 far corner (39+161, 146+16) inclusive');
  assert.equal(selectRowAt(39, 163, g), -1, 'gap rows y 163..166 belong to NO row');
  assert.equal(selectRowAt(39, 166, g), -1);
  assert.equal(selectRowAt(39, 167, g), 1);
  assert.equal(selectRowAt(201, 167, g), -1);
  assert.equal(selectBackZoneAt(120, 395), 0, 'MENU band strip 0,391,240,9 routes before rows');
  assert.equal(selectBackZoneAt(215, 385), 1, 'corner box 190,370,50,30');
  assert.equal(selectBackZoneAt(120, 300), -1);
  assert.equal(selectBackZoneAt(120, 475, { lcdW: 320, lcdH: 480 }), 0, 'the same strip lives at H-9 on every device');
  assert.equal(selectBackZoneAt(300, 470, { lcdW: 320, lcdH: 480 }), 1, 'corner box follows W-50/H-30 live');
});

test('two-tap: first tap MOVES, second tap CONFIRMS; closePhase!=0 swallows all (0x39ac0/0x39b24)', () => {
  assert.equal(selectTapOutcome(1, 0), 'move');
  assert.equal(selectTapOutcome(1, 1), 'confirm');
  assert.equal(selectTapOutcome(-1, 0), 'none');
});

test('countdown presentation values: 15 s ticks 15..1 and commits at elapsed > 14000 (0x3d728 bgt gate, 0x3d7f4 ldivmods)', () => {
  assert.deepEqual(rop2SelectTimerValue(15, 0), { remaining: 15000, displaySeconds: 15, expired: false });
  assert.equal(rop2SelectTimerValue(15, 14000).displaySeconds, 1);
  assert.equal(rop2SelectTimerValue(15, 14000).expired, false, 'NO commit at exactly 14000 (bgt, not bge)');
  assert.equal(rop2SelectTimerValue(15, 14001).expired, true, 'commit the moment it would show 0');
  assert.equal(rop2SelectTimerValue(15, 999999).displaySeconds, 0);
  // native quirk: the %60000 modulo also expires at whole-minute boundaries
  assert.equal(rop2SelectTimerValue(90, 30000).remaining, 60000);
  assert.equal(rop2SelectTimerValue(90, 30000).displaySeconds, 0);
  assert.equal(rop2SelectTimerValue(90, 30000).expired, true, 'sec = 0 at 60 s remaining (0x3d7f4 modulo chain)');
  assert.throws(() => rop2SelectTimerValue(0, 5), RangeError, 'timerTotalSec > 0 gate (0x3da88)');
});

test('timer strip art is i/IMG_STIMER 77x9 with 11 cells of 7 (0x3a4d4 literal 0x85ff8, magic-div 0x3d504)', () => {
  const rec = manifest.records.find((r) => r.name === 'i/IMG_STIMER');
  const img = manifest.images.find((i) => i.id === rec.imageIds[0]);
  assert.deepEqual([img.width, img.height], [77, 9]);
  assert.equal(img.width % 11, 0);
  assert.equal(img.width / 11, ROP2_SELECT.timer.frameWidth);
});

test('timed select plan paints pill/underline/3 digit cells/bar at the cited rects (0x3dacc-0x3db2c, 0x3d5d4-0x3d724)', () => {
  const g = rop2SelectGeometry({ lineCounts: [1, 1], showY: 0 });
  const plan = describeRoP2SelectDraw({ geometry: g, texts: ['예', '아니오'], sel: 0, timer: { totalSec: 15, elapsedMs: 0 } });
  const d = plan.draws;
  assert.deepEqual(d[0], { kind: 'rect', x: 0, y: 141, w: 240, h: 47, color: '#191817', alphaPct: 80 });
  assert.deepEqual(d[1], { kind: 'rect', x: 69, y: 188, w: 102, h: 12, color: '#191817', alphaPct: 80 }); // pill
  assert.deepEqual(d[2], { kind: 'rect', x: 70, y: 200, w: 100, h: 1, color: '#191817', alphaPct: 80 }); // underline
  assert.deepEqual(d.slice(3, 6).map((c) => [c.kind, c.srcX, c.x, c.y, c.w, c.h]), [
    ['strip-cell', 1 * 7, 77, 189, 7, 9], // tens of 15
    ['strip-cell', 5 * 7, 83, 189, 7, 9], // ones (x + fw - 1)
    ['strip-cell', 10 * 7, 90, 189, 7, 9], // unit glyph (cell 10, x + 2fw - 1)
  ]);
  assert.equal(d[6].w, 65); assert.equal(d[6].color, '#6d7867'); // bar bg 0x3d6e0 #0x41
  assert.equal(d[7].w, Math.floor((15 * 65) / 15), 'full bar at sec 15'); assert.equal(d[7].color, '#deead3');
  const late = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, timer: { totalSec: 15, elapsedMs: 14000 } });
  assert.equal(late.draws[7].w, Math.floor((1 * 65) / 15), '4 px at sec 1');
  const expired = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, timer: { totalSec: 15, elapsedMs: 15000 } });
  assert.deepEqual(expired.draws.slice(3, 5).map((c) => c.srcX), [0, 0], 'expired frame draws "00" (0x3d520-0x3d534)');
  assert.equal(expired.draws.filter((op) => op.color === '#deead3').length, 0, 'bar fill gone (sec 0 -> width 0 not emitted)');
  const untimed = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, timer: null });
  assert.ok(!untimed.draws.some((op) => op.kind === 'strip-cell'), 'untimed selects never draw a timer (0x3da90)');
});

test('row painting: selected = drawSelRectColor frame + white text; unselected = #303125 rect + #5c5c5c text (0x3a5bc-0x3a6b8)', () => {
  const g = rop2SelectGeometry({ lineCounts: [1, 1], showY: 0 });
  const plan = describeRoP2SelectDraw({ geometry: g, texts: ['첫 번째', '두 번째'], sel: 1 });
  const frame = plan.draws.find((op) => op.kind === 'select-frame');
  assert.deepEqual([frame.x, frame.y, frame.w, frame.h], [39, 167, 161, 16]);
  const unselected = plan.draws.filter((op) => op.kind === 'rect' && op.y === 146 && op.x === 43);
  assert.deepEqual([unselected[0].w, unselected[0].h, unselected[0].color, unselected[0].alphaPct], [153, 16, '#303125', 80]);
  const texts = plan.draws.filter((op) => op.kind === 'text');
  assert.deepEqual(texts.map((t) => [t.x, t.y, t.color]), [[46, 149, '#5c5c5c'], [46, 170, '#ffffff']]); // x+7, y+3
});

test('close-phase fade applies the table alphas; timeout path starts at phase 2 (0x3d92c-0x3d95c)', () => {
  const g = rop2SelectGeometry({ lineCounts: [1, 1], showY: 0 });
  const p1 = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, closePhase: 1 });
  const p1frame = p1.draws.find((op) => op.kind === 'select-frame');
  assert.equal(p1frame.alphaPct, 100, 'altFlag[0]=1 keeps the SAME selAlpha (@0x3a65c str fp — the old 80 was the unselected alpha)');
  assert.equal(p1frame.body, '#202020', 'altFlag[0]=1 swaps the body to the literal @0x3a6d4');
  assert.deepEqual(p1.draws.filter((op) => op.kind === 'text').map((op) => op.text), ['b'], 'altFlag[0]=1 omits the selected label (@0x3a66c skips @0x3a620)');
  const p2 = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, closePhase: 2 });
  assert.equal(p2.draws.find((op) => op.kind === 'select-frame').alphaPct, 100, 'altFlag[1]=0 -> selected frame full alpha');
  assert.equal(p1.draws.filter((op) => op.kind === 'rect' && op.color === '#303125')[0].alphaPct, 80);
  const p6 = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, closePhase: 6 });
  assert.equal(p6.draws.find((op) => op.kind === 'select-frame').alphaPct, 50, 'selectedAlpha[5]=50');
  const p7 = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, closePhase: 7 });
  assert.equal(p7.draws.find((op) => op.kind === 'select-frame').alphaPct, 0, 'last frame fully faded');
  assert.throws(() => describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, closePhase: 9 }), RangeError);
});

test('line-count helper feeds HF parity (rowH = 16*lines with the pack-2 extent wrap at 147)', () => {
  assert.equal(rope2LineCount('짧은 선택지', 147), 1);
  assert.equal(rope2LineCount('가'.repeat(20), 147), 2, '20 Korean chars = 20*11 extent > 147 once');
  assert.equal(rope2LineCount('둘;줄', 147), 2, 'native ; hard break');
  const g = rop2SelectGeometryFromTexts(['가'.repeat(20), '나'], { showY: 0 });
  assert.deepEqual(g.rows.map((r) => r.h), [32, 16]);
});

test('live device: the 320x480 phone re-centres EVERY _lcdG-derived rect (box 79/186, rows 186/207, backdrop w 320, timer on CX=160, yBase 228)', () => {
  const g = rop2SelectGeometry({ lineCounts: [1, 1], showY: 0, lcdW: 320, lcdH: 480 });
  assert.equal(g.boxX, 79);
  assert.equal(g.boxY, 186, 'showY + ((480-74-showY)-34)>>1 — the frozen 146/400 bake lands the box 40 px too high on this phone');
  assert.deepEqual(g.rows.map((r) => [r.x, r.y, r.w, r.h]), [[79, 186, 161, 16], [79, 207, 161, 16]]);
  assert.equal(g.yBase, 228); // 186-5+47
  assert.equal(g.lcdW, 320);
  assert.equal(g.cx, 160);
  const plan = describeRoP2SelectDraw({ geometry: g, texts: ['예', '아니오'], sel: 0, timer: { totalSec: 15, elapsedMs: 0 } });
  const d = plan.draws;
  assert.deepEqual([d[0].x, d[0].w, d[0].h], [0, 320, 47], 'backdrop spans the LIVE width');
  assert.equal(d[1].x, 160 - 51, 'pill = CX-0x33 (0x3dacc)');
  assert.equal(d[2].x, 160 - 50, 'underline = CX-0x32 (0x3daf8)');
  assert.equal(d[3].x, 160 - 43, 'digits = CX-0x2b (0x3db1c)');
  assert.equal(d[6].x, 160 - 26, 'bar = CX-26 (0x3d6cc + unit cell + 4)');
  assert.throws(() => describeRoP2SelectDraw({ geometry: { ...g, lcdW: undefined }, texts: ['a', 'b'], sel: 0 }), /lcdW must be the live device width/, 'a baked/missing width fails closed, never re-bakes 240');
});

test('validate fail-closed on a broken STIMER binding; paint throws before touching ctx', () => {
  const g = rop2SelectGeometry({ lineCounts: [1, 1], showY: 0 });
  const plan = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, timer: { totalSec: 15, elapsedMs: 100 } });
  assert.equal(validateRoP2SelectAssets(plan, { banks: { STIMER: [{ width: 77, height: 9 }] } }), true);
  assert.throws(() => validateRoP2SelectAssets(plan, {}), /rop2 select art unavailable: bank STIMER/);
  assert.throws(() => validateRoP2SelectAssets(plan, { banks: { STIMER: [{ width: 70, height: 9 }] } }), /70x9 != 77x9/);
  assert.throws(() => validateRoP2SelectAssets(plan, { banks: { STIMER: [{ width: 88, height: 9 }] } }), /frameWidth 8 != 7/);
  const calls = [];
  const ctx = { calls, globalAlpha: 1, save() {}, restore() {}, drawImage() { calls.push(1); }, fillRect() { calls.push(1); }, fillText() { calls.push(1); } };
  assert.throws(() => paintRoP2SelectPlan(ctx, plan, {}), /art unavailable/);
  assert.equal(calls.length, 0);
});

test('paint replays backdrop + cells via drawImage clip args', () => {
  const g = rop2SelectGeometry({ lineCounts: [1, 1], showY: 0 });
  const plan = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 1, timer: { totalSec: 15, elapsedMs: 0 } });
  const calls = [];
  const img = { width: 77, height: 9 };
  const ctx = {
    globalAlpha: 1,
    save() {}, restore() {},
    fillRect(...a) { calls.push(['fillRect', ...a, this.globalAlpha]); },
    drawImage(...a) { calls.push(['drawImage', ...a]); },
    fillText(t, x, y) { calls.push(['fillText', t, x, y]); },
  };
  const audit = paintRoP2SelectPlan(ctx, plan, { banks: { STIMER: [img] } });
  const cells = audit.audit.filter((a) => a.kind === 'strip-cell');
  assert.deepEqual(cells.map((c) => c.srcX), [7, 35, 70]);
  const clip = calls.find((c) => c[0] === 'drawImage' && c[2] === 7);
  assert.deepEqual(clip, ['drawImage', img, 7, 0, 7, 9, 77, 189, 7, 9]);
});

test('paint alpha DOMAINS: backdrop + unselected rows at 80 PERCENT (0.8), selected frame at 100 PERCENT (1.0), bar fills at 1.0 — the old /0xff scrambled them to 0.314/0.392 (EventMgr_drawSelect @0x3da60 mov ip,#0x50; MenuFrame_drawSelRectColor @0x62d48 -> DM_FillRectAlphaRGB @0x33d14)', () => {
  const g = rop2SelectGeometry({ lineCounts: [1, 1], showY: 0 });
  const plan = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 1, timer: { totalSec: 15, elapsedMs: 0 } });
  const calls = [];
  const ctx = {
    globalAlpha: 1,
    save() {}, restore() {},
    fillRect(...a) { calls.push(['fillRect', ...a, this.globalAlpha]); },
    drawImage() {}, fillText() {},
  };
  paintRoP2SelectPlan(ctx, plan, { banks: { STIMER: [{ width: 77, height: 9 }] } });
  const alphaOf = (y, h) => calls.find((c) => c[0] === 'fillRect' && c[2] === y && c[4] === h)[5];
  assert.equal(alphaOf(141, 47), 0.8, 'backdrop (0,141,240,47) — old /0xff: 0.314');
  assert.equal(alphaOf(146, 16), 0.8, 'unselected row 0 body (43,146,153,16) at unselAlpha 80 PERCENT');
  assert.equal(alphaOf(167, 16), 1, 'selected row 1 frame body (42,167,155,16) at selAlpha 100 PERCENT — old /0xff: 0.392');
  assert.equal(alphaOf(188, 12), 0.8, 'timer pill 80 PERCENT (0x3dac0-0x3db08)');
  assert.equal(calls.filter((c) => c[0] === 'fillRect' && c[5] === 1 && c[2] === 193).length, 2, 'bar bg + fill at alphaPct 100');
  // guard rule at the shared painter: the divisor comes from the field NAME
  assert.equal(rop2AlphaFraction(plan.draws[0], 'backdrop'), 0.8);
  assert.throws(() => rop2AlphaFraction({ ...plan.draws[0], alphaPct: 0x50 / 0xff }, 'scrambled'), /not an integer PERCENT/);
});

test('domain guard pins every select alpha table entry as a valid PERCENT (close fade 100..0 never byte-domain)', () => {
  assert.deepEqual(Array.from(ROP2_SELECT.close.selectedAlpha).map((v) => rop2AlphaPct(v)), [1, 1, 1, 1, 1, 0.5, 0]);
  assert.deepEqual(Array.from(ROP2_SELECT.close.unselectedAlpha).map((v) => rop2AlphaPct(v)), [0.8, 0.8, 0.8, 0.5, 0, 0, 0]);
  assert.equal(rop2AlphaPct(ROP2_SELECT.rowColors.selectedAlphaPct), 1);
  assert.equal(rop2AlphaPct(ROP2_SELECT.box.backdropAlphaPct), 0.8);
  assert.throws(() => rop2AlphaPct(0xff), /not an integer PERCENT 0\.\.100/);
});

test('S10-06: choice plan appends unconditional bottom MENU band (GameMenu_drawClrMenu 0x47304 called by EventMgr_Render 0x3fc08)', () => {
  const g = rop2SelectGeometry({ lineCounts: [1, 1], showY: 0, lcdW: 240, lcdH: 400 });
  const plan = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0 });
  const rect = plan.draws.find((d) => d.kind === 'rect' && d.y === 400 - 9 && d.h === 9);
  assert.ok(rect, 'bottom band rect op exists');
  assert.equal(rect.x, 0);
  assert.equal(rect.w, 240);
  assert.equal(rect.color, '#0e110c');
  assert.equal(rect.alphaPct, 80);

  const img = plan.draws.find((d) => d.kind === 'image' && d.bank === 'GUI' && d.child === 12);
  assert.ok(img, 'bottom MENU label image op exists');
  assert.equal(img.x, 240 - 2);
  assert.equal(img.y, 400 - 1);
  assert.equal(img.anchor, 0x24);

  // Paint execution blits both the rect and the image anchor
  const calls = [];
  const fakeGui = [null, null, null, null, null, null, null, null, null, null, null, null, { width: 36, height: 7 }];
  const ctx = {
    globalAlpha: 1,
    save() {}, restore() {},
    fillRect(...a) { calls.push(['fillRect', ...a, this.globalAlpha]); },
    drawImage(...a) { calls.push(['drawImage', ...a]); },
    fillText() {},
  };
  paintRoP2SelectPlan(ctx, plan, { banks: { GUI: fakeGui } });
  const fill = calls.find((c) => c[0] === 'fillRect' && c[2] === 391 && c[4] === 9);
  assert.ok(fill, 'DM_FillRectAlphaRGB 0x4734c executed');
  assert.equal(fill[5], 0.8, 'alpha 80%');
  const draw = calls.find((c) => c[0] === 'drawImage' && c[1] === fakeGui[12]);
  assert.ok(draw, 'IMG_GUI child 12 blitted');
  // applyAnchor(238, 399, 36, 7, 0x24) -> [202, 392]
  assert.deepEqual(draw.slice(2), [202, 392], 'anchored at (202, 392)');
});

