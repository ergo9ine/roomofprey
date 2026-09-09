/** Pack-2 script-choice select: cursor wrap (CS-01), live map showY (CS-03),
 *  close-fade blink frames (P2-SEL-03) and zero-alpha ghost labels (P2-SEL-04).
 *  Every expectation is pinned to guest words in
 *  .analysis/rop2/native/assets/guest/libroomofprey2.arm32 (text VA == file
 *  offset); the first test pins the words, the rest pin the port behavior.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { createRoP2SelectAdapter } from '../src/ui/rop2/host/select.js';
import {
  ROP2_SELECT,
  describeRoP2SelectDraw,
  rop2SelectGeometryFromTexts,
  paintRoP2SelectPlan,
} from '../src/render/rop2/select.js';
import { rop2Css565 } from '../src/render/rop2/prim565.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const ASSETS2 = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS2, 'maps.json')) && fs.existsSync(path.join(ASSETS2, 'manifest.json'));

test('guest words: the select key route, the showY box arm, the fade table and the row-text gates', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    // CS-01: EventMgr_KeyPressed -> MenuFrame_keyUpDown -> MenuFrame_shiftRow.
    [0x3d434, 0xea0090a9, 'KeyPressed: b MenuFrame_keyUpDown @0x616e0'],
    [0x616e4, 0x0a000006, 'keyUpDown: UP(-1) beq -> the mvn r1,#2 arm'],
    [0x61704, 0xe3e01002, 'keyUpDown: mvn r1,#2 (UP)'],
    [0x61708, 0xeaffffb0, 'keyUpDown: b MenuFrame_shiftRow @0x615d0'],
    [0x6170c, 0xe3710002, 'keyUpDown: DOWN(-2) cmn arm'],
    [0x61620, 0xe2405001, 'shiftRow UP path: sub r5,r0,#1 (row-1)'],
    [0x61628, 0xe0251593, 'shiftRow UP path: mla (first row -> last row: WRAP)'],
    [0x61638, 0xa2425001, 'shiftRow: ragged-row clamp subge r5,r2,#1'],
    [0x3c6bc, 0x03a06003, 'setSelect: op64 (EQ arm) builds 3 rows — moveq r6,#3'],
    // CS-03: the box hangs off Map_getShowY, not the DP rect.
    [0x5d024, 0xe1d300fa, 'Map_getShowY: ldrsh r0,[map,#0xa]'],
    [0x5c47c, 0xe0600004, 'Map_initVar: rsb r0,r0,r4'],
    [0x5c480, 0xe08c00c0, 'Map_initVar: add r0,ip,r0,asr#1'],
    [0x5c484, 0xe1c300ba, 'Map_initVar: strh r0,[map,#0xa] (showY)'],
    [0x3c7dc, 0xeb00820b, 'setSelect: bl Map_getShowY @0x5d010'],
    [0x3c7e4, 0xe247704a, 'setSelect boxY: sub #0x4a (H-74)'],
    [0x3c7e8, 0xe0477840, 'setSelect boxY: sub showY'],
    [0x3c7ec, 0xe0476846, 'setSelect boxY: sub contentH'],
    [0x3c7f0, 0xe08440c6, 'setSelect boxY: add showY + half'],
    [0x3c7f4, 0xe1c540bc, 'setSelect boxY: strh boxY'],
    // P2-SEL-03: the altFlag arm (selected row only) uses body literal
    // @0x3a6d4 at the same selAlpha and skips HF_DrawText2.
    [0x3a6d4, 0x00202020, 'alt arm selected-body literal #202020'],
    [0x3a5b8, 0x1a00001c, 'drawSelectBar: altFlag bne -> the alt arm @0x3a630'],
    [0x3a65c, 0xe58db00c, 'alt arm: str fp,[sp,#0xc] (the SAME selAlpha)'],
    [0x3a66c, 0xeaffffec, 'alt arm: b past the HF_DrawText2 call @0x3a620'],
    // P2-SEL-04: each row gates its own text on its own alpha.
    [0x3a5f8, 0xe35b0000, 'selected text gate: cmp fp,#0 (selAlpha)'],
    [0x3a5fc, 0x0a000008, 'selected text gate: beq skips the label'],
    [0x3a6b4, 0xe35a0000, 'unselected text gate: cmp sl,#0 (unselAlpha)'],
    [0x3a6b8, 0x1affffd1, 'unselected text gate: bne draws the label'],
    [0x3a6bc, 0xeaffffd8, 'unselected text gate: fall-through skips it'],
  ];
  for (const [addr, w, why] of pins) assert.equal(BIN.readUInt32LE(addr), w, `${addr.toString(16)}: ${why}`);
  assert.deepEqual(Array.from(BIN.subarray(0x85fcc + 0x10, 0x85fcc + 0x18)), [1, 0, 1, 0, 0, 0, 0, 0], 'altFlags @0x85fcc+0x10');
  assert.deepEqual(Array.from(BIN.subarray(0x85fcc + 0x18, 0x85fcc + 0x20)), [100, 100, 100, 100, 100, 50, 0, 0], 'selAlpha @0x85fcc+0x18');
  assert.deepEqual(Array.from(BIN.subarray(0x85fcc + 0x20, 0x85fcc + 0x28)), [80, 80, 80, 50, 0, 0, 0, 0], 'unselAlpha @0x85fcc+0x20');
});

function bare() {
  return new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP2_PACK, clearCount: 0 });
}
function openSelect64(s, timer = 0) {
  s.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 64, operands: Uint8Array.from([timer, 0, 1, 2, 3, 40, 41, 42]), offset: 0 }] }];
  s.pump();
  assert.equal(s.wait, 'select');
  assert.equal(s.select.options.length, 3);
}
function openSelect65(s, timer = 0) {
  s.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 65, operands: Uint8Array.from([timer, 0, 1, 2, 40, 41]), offset: 0 }] }];
  s.pump();
  assert.equal(s.wait, 'select');
  assert.equal(s.select.options.length, 2);
}

test('CS-01: script-choice arrows WRAP at the ends (MenuFrame_shiftRow @0x615d0), never clamp', () => {
  const s = bare();
  openSelect64(s);
  assert.equal(s.select.selected, 0);
  assert.deepEqual(s.moveSelectCursor(-1), { moved: true, selected: 2 });
  assert.equal(s.select.selected, 2, 'UP at row 0 wraps to row 2 (@0x6161c-0x61640)');
  assert.deepEqual(s.moveSelectCursor(1), { moved: true, selected: 0 });
  assert.equal(s.select.selected, 0, 'DOWN at the last row wraps to row 0 (@0x61644-0x6168c)');
  s.moveSelectCursor(1);
  assert.equal(s.select.selected, 1, 'middle moves are unchanged');
  s.moveSelectCursor(1);
  assert.equal(s.select.selected, 2);
  s.moveSelectCursor(-1);
  assert.equal(s.select.selected, 1);
  assert.deepEqual(s.moveSelectCursor(0), { moved: false, selected: 1 }, 'delta 0 still rests');
  const cursors = s.effects.filter((e) => e.type === 'selectCursor').map((e) => e.selected);
  assert.deepEqual(cursors, [2, 0, 1, 2, 1], 'every wrap pushes its selectCursor effect');

  const two = bare();
  openSelect65(two);
  two.moveSelectCursor(-1);
  assert.equal(two.select.selected, 1, '2-row UP at row 0 wraps to row 1');
  two.moveSelectCursor(1);
  assert.equal(two.select.selected, 0, '2-row DOWN at row 1 wraps to row 0');

  const answered = bare();
  openSelect64(answered);
  answered.beginSelectConfirm(0, answered.select.id);
  assert.deepEqual(
    answered.moveSelectCursor(-1),
    { moved: false, answered: true, selected: 0 },
    'the answered guard (@0x3d428) still refuses during the fade',
  );
});

test('CS-01: the host arrow keys ride the same wrap through selectShift', () => {
  const s = bare();
  openSelect64(s);
  const adapter = createRoP2SelectAdapter({
    canvas: { width: 240, height: 400 },
    publish: () => {},
    session: {
      selectState: () => (s.wait === 'select' ? s.select : null),
      selectShift: (d) => s.moveSelectCursor(d),
    },
  });
  adapter.mount();
  assert.equal(adapter.handleKey('up'), 'shift:-1');
  assert.equal(s.select.selected, 2, 'ArrowUp at row 0 highlights row 2');
  assert.equal(adapter.handleKey('down'), 'shift:1');
  assert.equal(s.select.selected, 0, 'ArrowDown at row 2 highlights row 0');
});

function makeBootRenderer() {
  const base = new URL('../public/assets2/', import.meta.url);
  const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', base), 'utf8'));
  const dims = new Map(manifest.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {}, fillRect() {}, drawImage() {}, fillText() {},
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }; },
    putImageData() {},
  };
  const renderer = {
    ctx,
    async loadImage(src) {
      const dim = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: dim.width, height: dim.height, px: new Uint8ClampedArray(dim.width * dim.height * 4) };
    },
  };
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(new URL(name, base), 'utf8'));
  return { renderer, fetchJson };
}
async function bootAtOpeningSelect() {
  const { renderer, fetchJson } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  for (let n = 0; n < 5000 && s.wait !== 'select'; n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.wait, 'select', 'the opening tutorial select');
  return boot;
}
function selectSeamFor(s, { showY = null } = {}) {
  return {
    selectState: () => (s.wait === 'select' && s.select ? {
      options: s.select.options.map((o) => ({ labelText: String(o.labelText ?? '') })),
      selected: s.select.selected,
      closePhase: s.select.closePhase,
      timerTotalSec: s.select.timerTotalSec,
      timerElapsedMs: s.select.timerElapsedMs,
      id: s.select.id,
      opcode: s.select.opcode,
    } : null),
    ...(showY === null ? {} : { selectShowY: () => showY }),
    selectMove: (row) => s.pickSelectRow(row),
    selectShift: (d) => s.moveSelectCursor(d),
    selectConfirm: (row, id) => s.beginSelectConfirm(row, id),
    selectBack: () => s.setSelectTimerPaused(true),
  };
}

test('CS-03: the shipped map-0 select sits on the live showY=90, 45 px below the showY-0 box', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const boot = await bootAtOpeningSelect();
  const s = boot.session;
  assert.equal(s.mapId, 0, 'the opening scene SCR_M_00 runs on map 0');
  assert.deepEqual([s.camFx.view.mapW, s.camFx.view.mapH], [320, 220], 'mt/IMG_M_00 is 320x220');
  assert.equal(s.camFx.view.showY, 90, 'Map_initVar @0x5c47c: 50 + ((300-220)>>1)');
  assert.equal(s.select.opcode, 65);
  assert.equal(s.select.options.length, 2);
  assert.equal(s.select.selected, 0);

  const live = createRoP2SelectAdapter({
    canvas: { width: 240, height: 400 }, publish: () => {},
    session: selectSeamFor(s, { showY: s.camFx.view.showY }),
  });
  live.mount();
  const g = live.geometry();
  assert.deepEqual(g.rows.map((r) => [r.x, r.y, r.w, r.h]), [[39, 191, 161, 16], [39, 212, 161, 16]], 'native row tops at showY=90 (@0x3c7d4-0x3c7f4)');
  assert.equal(live.plan().boxY, 191, 'the painted box sits on the same origin');
  assert.equal(live.handlePointer(119, 220), 'move', 'the original center of row 1 moves the highlight there');
  assert.equal(s.select.selected, 1);

  const legacy = createRoP2SelectAdapter({
    canvas: { width: 240, height: 400 }, publish: () => {},
    session: selectSeamFor(s),
  });
  legacy.mount();
  assert.deepEqual(legacy.geometry().rows.map((r) => r.y), [146, 167], 'a session without the seam keeps the showY-0 default');
});

test('P2-SEL-03: closePhase 1 and 3 paint the selected frame #202020 at selAlpha with NO selected label', () => {
  assert.equal(ROP2_SELECT.rowColors.selectedAltBody, '#202020', 'the alt-arm body literal @0x3a6d4');
  const g = rop2SelectGeometryFromTexts(['a', 'b']);
  for (const closePhase of [1, 3]) {
    const plan = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, closePhase });
    const frame = plan.draws.find((op) => op.kind === 'select-frame');
    assert.equal(frame.alphaPct, 100, `phase ${closePhase}: the SAME selAlpha (@0x3a65c), not unselAlpha`);
    assert.equal(frame.body, '#202020', `phase ${closePhase}: the alt body (@0x3a638/@0x3a6d4)`);
    const texts = plan.draws.filter((op) => op.kind === 'text');
    assert.deepEqual(texts.map((op) => op.text), ['b'], `phase ${closePhase}: no selected label (@0x3a66c skips @0x3a620)`);
  }
  for (const closePhase of [2, 4]) {
    const plan = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, closePhase });
    const frame = plan.draws.find((op) => op.kind === 'select-frame');
    assert.equal(frame.alphaPct, 100);
    assert.equal(frame.body, undefined, `phase ${closePhase}: altFlag=0 keeps the green body`);
    assert.deepEqual(plan.draws.filter((op) => op.kind === 'text').map((op) => op.text), ['a', 'b']);
  }
});

test('P2-SEL-04: a row whose fade alpha hits 0 paints no label (phases 5/6 unselected, phase 7 both)', () => {
  const g = rop2SelectGeometryFromTexts(['a', 'b']);
  const labelsOf = (closePhase, sel) => describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel, closePhase })
    .draws.filter((op) => op.kind === 'text').map((op) => op.text);
  assert.deepEqual(labelsOf(4, 0), ['a', 'b'], 'unselAlpha 50 still draws');
  assert.deepEqual(labelsOf(5, 0), ['a'], 'unselAlpha 0 (@0x3a6b4) drops the unselected label only');
  assert.deepEqual(labelsOf(5, 1), ['b'], 'the surviving label follows sel');
  assert.deepEqual(labelsOf(6, 0), ['a']);
  assert.deepEqual(labelsOf(7, 0), [], 'selAlpha 0 (@0x3a5f8) drops the selected label too');
  assert.deepEqual(labelsOf(7, 1), []);
  for (const closePhase of [5, 6, 7]) {
    const plan = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, closePhase });
    assert.equal(plan.draws.filter((op) => op.kind === 'select-frame').length, 1, `phase ${closePhase}: the frame op stays (alpha-0 paints nothing @0x33d28)`);
    assert.equal(plan.draws.filter((op) => op.kind === 'rect' && op.color === '#303125').length, 1, `phase ${closePhase}: the unselected rect op stays`);
  }
});

test('P2-SEL-03 paint: the blink frame body lands #202020 at full alpha and only the unselected label draws', () => {
  const g = rop2SelectGeometryFromTexts(['a', 'b']);
  const plan = describeRoP2SelectDraw({ geometry: g, texts: ['a', 'b'], sel: 0, closePhase: 1 });
  const fills = [];
  const texts = [];
  let style = '';
  const ctx = {
    globalAlpha: 1,
    save() {}, restore() {}, drawImage() {},
    set fillStyle(v) { style = v; },
    get fillStyle() { return style; },
    fillRect(...a) { fills.push([style, ...a, this.globalAlpha]); },
    fillText(t, x, y) { texts.push([t, x, y]); },
  };
  const audit = paintRoP2SelectPlan(ctx, plan, {});
  assert.deepEqual(audit.audit.filter((e) => e.kind === 'text').map((e) => e.text), ['b']);
  const body = fills.find((f) => f[1] === 42 && f[2] === 146 && f[3] === 155 && f[4] === 16);
  assert.ok(body, 'the selected body rect (x+3, y, w-6, h) is painted');
  assert.equal(body[0], rop2Css565('#202020'), 'the blink body colour after the 565 round trip');
  assert.equal(body[5], 1, 'at selAlpha 100 (full opacity)');
  assert.deepEqual(texts.map((e) => e[0]), ['b'], 'only the unselected label reaches fillText');
});
