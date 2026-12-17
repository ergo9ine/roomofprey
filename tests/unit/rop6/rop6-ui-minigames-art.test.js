/**
 * Pack-6 in-play UI wave: structural fixes for
 *   P6-UI-03  Form 9 MiniGame_Jigsaw (canonical setupJigsaw + form-9 art)
 *   P6-UI-15  Form 23 Talent (_sgSkipBut visibility + sprite 152:0 + text slots
 *             + non-modal tap gate)
 *   P6-UI-27  QTE set 225 (animated cut source + verdict data 18/21/25/26 +
 *             native 0.80 backdrop alpha)
 *   P6-UI-30  Form 42 PassDecode ('*' glyph, strike/ball/miss digit banks,
 *             horizontal try-count layout)
 *
 * Everything asserts against the staged pack-6 bytes (gameui 1_8 / 1_41 /
 * 1_22 and sprite sets 23 / 142 / 152 / 225 / 794) so geometry drift fails
 * loudly. Run:
 *   node --experimental-vm-modules --test tests/unit/rop6/rop6-ui-minigames-art.test.js
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { createRoP6Minigame, roP6MinigameSpec } from '../../../src/packs/rop6/core/minigames/minigame.js';
import {
  ROP6_JIGSAW_DIM_ALPHA,
  ROP6_JIGSAW_PIECE_SET,
  ROP6_JIGSAW_SET,
  ROP6_PASSDECODE_MARK_BASES,
  paintRop6JigsawArt,
  planRop6JigsawArt,
  planRop6PassDecodeTryCount,
  planRop6TalentStopAct,
  planRop6TalentText,
  planRoP6PassDecodeWidgets,
  roP6TalentVisible,
} from '../../../src/packs/rop6/render/inplay-art.js';
import { ROP6_QTE_BACKDROP_ALPHA, planRoP6TimingWidget } from '../../../src/packs/rop6/render/timing-paint.js';
import { createRoP6TalentUi, rop6TalentTapGate } from '../../../src/packs/rop6/ui/talent-screen.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import { rop6UiFormElements } from '../../../src/packs/rop6/ui/binder.js';
import { rop6AdjustFormTree } from '../../../src/packs/rop6/ui/summary.js';
import { parseRoP6SpriteSet } from '../../../src/packs/rop6/render/sprite.js';
import { parseRoP6Tables } from '../../../src/packs/rop6/core/tables.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const GAMEUI = path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png');
const SPRITES = path.join(ROOT, 'public', 'assets6', 'blobs', 'sprite.png');
const INFO = new Uint8Array(fs.readFileSync(path.join(GAMEUI, '0.bin')));

function loadForm(formIndex) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(GAMEUI, `1_${formIndex}.bin`)));
  const form = parseRoP6Form(bytes, { formIndex });
  const adj = rop6AdjustFormTree(form, bytes);
  const elements = rop6UiFormElements(bytes, INFO, form);
  const rectOf = (name) => {
    const el = elements.find((e) => e.name === name);
    if (!el) return null;
    const a = adj.get(el.offset);
    return a ? { x: a.x, y: a.y, w: a.w, h: a.h } : { ...el.rect };
  };
  return { bytes, form, elements, rectOf };
}

function loadSet(setNo) {
  return parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(SPRITES, `1_${setNo}.bin`))), setNo);
}

function tickN(mg, n) {
  for (let i = 0; i < n; i += 1) mg.state.tick();
}

function placePiece(mg, id) {
  const p = mg.state.read().pieces.find((q) => q.id === id);
  assert.ok(p, `piece ${id} exists`);
  const hit = mg.state.press(p.x + (p.w >> 1), p.y + (p.h >> 1));
  assert.equal(hit.hit, true, `piece ${id} is grabbable at its tray cell`);
  mg.state.dragTo(p.home.x + (p.w >> 1), p.home.y + (p.h >> 1));
  return mg.state.lift();
}

function placeAll(mg) {
  const ids = mg.state.read().pieces.filter((p) => !p.placed).map((p) => p.id);
  for (const id of ids) placePiece(mg, id);
  return mg.state.read();
}

function fakeHost(sets, images) {
  return {
    sets: new Map(sets),
    images: new Map(images),
    ensureSet() {},
    ensureImage() {},
    imageSetOf: (setNo) => {
      const parsed = sets.get(setNo);
      return parsed ? parsed.header.imageSetNo : setNo;
    },
    makeCanvas() {
      throw new Error('jigsaw paint must not build a scratch canvas');
    },
    frame: 0,
    scratch: new Map(),
  };
}

test('P6-UI-03: Form 9 anchored panels + SET_24 pin the jigsaw board/tray geometry', () => {
  const f9 = loadForm(8);
  assert.deepEqual(f9.rectOf('m_pnlPlayGround'), { x: 118, y: 75, w: 1044, h: 608 });
  assert.deepEqual(f9.rectOf('m_pnlPuzzleArea'), { x: 362, y: 235, w: 548, h: 300 });
  assert.deepEqual(f9.rectOf('m_pnlTouch_CancelBtn'), { x: 0, y: 0, w: 130, h: 121 });
  const bg = loadSet(23);
  assert.equal(bg.header.imageSetNo, 23);
  assert.deepEqual(bg.spriteDatas[0].cuts[0].frame, 0);
  assert.equal(bg.frames[0].parts[0].image, 0, 'the whole 1117x694 card is one image');
  const tables = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'xlsx.png', 'container.bin'))));
  const s24 = tables.sheets.SET_24;
  const dv = new DataView(s24.rows.buffer, s24.rows.byteOffset, s24.rows.byteLength);
  assert.equal(s24.count, 5);
  assert.equal(s24.stride, 4);
  assert.deepEqual([dv.getInt16(0, true), dv.getUint8(2), dv.getUint8(3)], [ROP6_JIGSAW_PIECE_SET, 4, 3], 'SET_24 row 0 = piece set 31, 4x3');
  assert.ok(loadSet(ROP6_JIGSAW_PIECE_SET).spriteDatas.length >= 12, 'set 31 ships the 12 pieces');
  const bad = createRoP6Minigame({ game: 'jigsaw', key: 1, win: 7, lose: 9 });
  assert.match(bad.state.refused, /SET_24 row 1: piece set -1/, 'unarmed SET_24 rows take the native SetDead(1) leg');
  assert.equal(bad.state.read().count, 0);
});

test('P6-UI-03: op226 decodes into a real jigsaw machine (no refusal)', () => {
  const spec = roP6MinigameSpec(226, [0, 0, 0, 0, 7, 0, 9, 0]);
  assert.deepEqual([spec.game, spec.win, spec.lose], ['jigsaw', 7, 9]);
  const mg = createRoP6Minigame(spec);
  assert.equal(mg.state.refused, undefined, 'op226 no longer refuses by name');
  const snap = mg.state.read();
  assert.deepEqual([snap.mode, snap.cols, snap.rows, snap.count], [3, 4, 3, 12]);
  assert.deepEqual(snap.board, { x: 362, y: 235, w: 548, h: 300 });
  assert.deepEqual(snap.playground, { x: 118, y: 75, w: 1044, h: 608 });
  for (const p of snap.pieces) {
    assert.ok(p.x >= snap.playground.x && p.x + p.w <= snap.playground.x + snap.playground.w, `piece ${p.id} inside the tray x`);
    assert.ok(p.y >= snap.playground.y && p.y + p.h <= snap.playground.y + snap.playground.h, `piece ${p.id} inside the tray y`);
    assert.equal(p.placed, false);
    assert.deepEqual([p.w, p.h], [137, 100], 'the 548x300 board divides exactly into 4x3 cells');
  }
  assert.deepEqual(new Set(snap.pieces.map((p) => `${p.x},${p.y}`)).size, 12, 'tray slots are distinct');
  assert.equal(mg.state.press(1279, 767).hit, false, 'an empty tap never grabs');
});

test('P6-UI-03: drag/snap completes the puzzle through the win outro', () => {
  const mg = createRoP6Minigame({ game: 'jigsaw', win: 7, lose: 9 });
  tickN(mg, 11);
  assert.equal(mg.state.read().mode, 0, 'intro settles into play');
  const first = mg.state.read().pieces[0];
  mg.state.press(first.x + (first.w >> 1), first.y + (first.h >> 1));
  mg.state.dragTo(first.home.x + (first.w >> 1) + 15, first.home.y + (first.h >> 1));
  assert.equal(mg.state.lift().placed, false, 'native snap refuses >14 px on either axis');
  const moved = mg.state.read().pieces[0];
  mg.state.press(moved.x + (moved.w >> 1), moved.y + (moved.h >> 1));
  mg.state.dragTo(first.home.x + (first.w >> 1) + 14, first.home.y + (first.h >> 1) + 14);
  assert.equal(mg.state.lift().placed, true, 'native snap accepts exactly 14 px');
  const done = placeAll(mg);
  assert.equal(done.placed, 12);
  assert.equal(done.mode, 4);
  assert.equal(done.won, true);
  assert.equal(done.pending, 7);
  tickN(mg, 11);
  assert.deepEqual(mg.state.verdict(), { decided: true, scp: 7 });
  // A placed piece is locked at its home cell.
  const p0 = mg.state.read().pieces[0];
  assert.deepEqual([p0.x, p0.y], [p0.home.x, p0.home.y]);
});

test('P6-UI-03: cancel takes the lose script through the same outro', () => {
  const mg = createRoP6Minigame({ game: 'jigsaw', win: 7, lose: 9 });
  mg.cancel();
  assert.equal(mg.state.read().pending, 9);
  tickN(mg, 11);
  assert.deepEqual(mg.state.verdict(), { decided: true, scp: 9 });
});

test('P6-UI-03: jigsaw art uses SET_24 piece set 31 + set-23 card + 50% intro dim', () => {
  const f9 = loadForm(8);
  const panels = { bg: f9.rectOf('m_pnlBGSkinArea'), cancel: f9.rectOf('m_pnlTouch_CancelBtn') };
  const fresh = createRoP6Minigame({ game: 'jigsaw', win: 7, lose: 9 });
  const intro = planRop6JigsawArt(fresh.state.read(), panels);
  assert.equal(intro.dim, ROP6_JIGSAW_DIM_ALPHA, 'native FillAlphaRect(0x32 = 50) @0x1a0a5a');
  assert.equal(intro.sprites[0].set, ROP6_JIGSAW_SET);
  assert.equal(intro.sprites[0].data, 0);
  assert.deepEqual([intro.sprites[0].x, intro.sprites[0].y], [82, 37]);
  assert.ok(intro.sprites.some((s) => s.set === 142 && s.key === 'jigsawCancel'));

  tickN(fresh, 11);
  const snap = fresh.state.read();
  const plan = planRop6JigsawArt(snap, panels);
  assert.equal(plan.dim, 0, 'play state has no intro dim');
  assert.deepEqual(plan.board, { x: 362, y: 235, w: 548, h: 300 }, 'm_pnlPuzzleArea');
  assert.deepEqual(plan.playground, { x: 118, y: 75, w: 1044, h: 608 }, 'm_pnlPlayGround');
  const pieceSprites = plan.sprites.filter((s) => s.set === ROP6_JIGSAW_PIECE_SET);
  assert.equal(pieceSprites.length, 12, 'SET_24 row 0: sprite set 31 ships 12 pieces');
  assert.deepEqual(pieceSprites.map((s) => s.data), Array.from({ length: 12 }, (_, i) => i));
  const p0 = snap.pieces[0];
  const piece0 = plan.sprites.find((s) => s.key === 'jigsawPiece0');
  assert.deepEqual([piece0.x, piece0.y], [p0.x, p0.y]);

  placePiece(fresh, 0);
  const placed = planRop6JigsawArt(fresh.state.read(), panels).sprites.find((s) => s.key === 'jigsawPiece0');
  assert.equal(placed.placed, true);
  assert.deepEqual([placed.x, placed.y], [p0.home.x, p0.home.y]);
});

test('P6-UI-03: paintRop6JigsawArt dims first, then blits card + 12 set-31 pieces', () => {
  const f9 = loadForm(8);
  const sets = new Map([[23, loadSet(23)], [ROP6_JIGSAW_PIECE_SET, loadSet(ROP6_JIGSAW_PIECE_SET)], [142, loadSet(142)]]);
  const images = new Map([
    ['23:0', { w: 1117, h: 694, rgba: new Uint8Array(4) }],
    ['23:1', { w: 1, h: 1, rgba: new Uint8Array(4) }],
    ['161:0', { w: 127, h: 127, rgba: new Uint8Array(4) }],
    ['161:1', { w: 127, h: 127, rgba: new Uint8Array(4) }],
  ]);
  for (let id = 0; id < 12; id += 1) images.set(`31:${id}`, { w: 200, h: 150, rgba: new Uint8Array(4) });
  const fresh = createRoP6Minigame({ game: 'jigsaw', win: 7, lose: 9 });
  const plan = planRop6JigsawArt(fresh.state.read(), { bg: f9.rectOf('m_pnlBGSkinArea'), cancel: f9.rectOf('m_pnlTouch_CancelBtn') });
  const calls = [];
  const pctx = {
    globalAlpha: 1,
    fillStyle: '',
    save() { calls.push({ k: 'save' }); },
    restore() { calls.push({ k: 'restore' }); },
    fillRect(x, y, w, h) { calls.push({ k: 'fill', x, y, w, h, alpha: this.globalAlpha }); },
    drawImage(img, ...args) { calls.push({ k: 'draw', args }); },
  };
  const out = paintRop6JigsawArt(pctx, plan, fakeHost(sets, images));
  assert.equal(out.dim, ROP6_JIGSAW_DIM_ALPHA);
  assert.deepEqual(calls[0], { k: 'save' });
  assert.deepEqual(calls[1], { k: 'fill', x: 0, y: 0, w: 1280, h: 768, alpha: 0.5 });
  assert.equal(out.missing, false);
  assert.equal(out.drawn, 14, 'card + cancel + 12 pieces drew');
  assert.equal(calls.filter((c) => c.k === 'draw').length, 16, 'card/cancel carry two parts each; pieces one');
  assert.equal(calls.filter((c) => c.k === 'draw' && c.args.length === 8).length, 0, 'no source-clipped fallback blits');
});

test('P6-UI-15: _sgSkipBut is visible through the model skip verb and 152:0 replaces the STOP! text', () => {
  const f23 = loadForm(22);
  assert.deepEqual(f23.rectOf('_sgSkipBut'), { x: 1221, y: 719, w: 61, h: 51 });
  const base = { alive: true, state: 6, skip: true };
  assert.equal(roP6TalentVisible(base)('_sgSkipBut'), true);
  assert.equal(roP6TalentVisible({ ...base, skip: false })('_sgSkipBut'), false);
  assert.equal(roP6TalentVisible({ ...base, alive: false })('_sgSkipBut'), false);

  const ui = createRoP6TalentUi({});
  ui.start({});
  ui.talk({ char: 0, voice: 1, text: 'abcde', a4: 20 });
  const v = ui.view();
  assert.equal(v.skip, true, 'a live talk line shows the staged skip button');
  assert.equal(v.skipTyped, false);
  assert.equal(ui.skip().status, 'skipped');
  assert.equal(ui.view().talk.shown, 5, 'skip completes the typed line');
  assert.equal(ui.skip().status, 'ignored');

  const stop = planRop6TalentStopAct({ alive: true, talk: { stop: { act: true } } }, { x: 640, y: 384 }, 3);
  assert.deepEqual(stop.sprites, [{ key: 'talentStopAct', set: 152, data: 0, cut: 3, x: 640, y: 384 }]);
  assert.equal(loadSet(152).spriteDatas[0].cuts.length, 28, 'set 152 data 0 is the 28-cut STOP act');
  assert.deepEqual(planRop6TalentStopAct({ alive: true, talk: { stop: { act: false } } }, null).sprites, []);
});

test('P6-UI-15: Talent text plans rop6TxtDraw 0x11/0x12 slots and non-modal taps stay open', () => {
  const f23 = loadForm(22);
  const slots = planRop6TalentText({
    alive: true,
    card: { kind: 'restart' },
    label: '재시작',
    stages: 3,
    monos: [{ pos: 0, text: '메모', alpha: 50 }],
    talk: { name: '형사', text: '본문' },
  }, f23.rectOf).slots;
  assert.ok(slots.some((s) => s.role === 'card' && s.align === 0x12));
  assert.ok(slots.some((s) => s.role === 'mono0' && s.align === 0x12));
  assert.ok(slots.some((s) => s.role === 'talkName' && s.align === 0x11));
  assert.ok(slots.some((s) => s.role === 'talkBody' && s.align === 0x11));
  assert.ok(slots.every((s) => s.slot === 0), 'canonical EFont slot 0');

  const ui = createRoP6TalentUi({});
  ui.start({});
  ui.attack();
  const attackView = ui.view();
  assert.equal(attackView.attack, true);
  assert.deepEqual(rop6TalentTapGate(attackView), {
    blocking: false, nonModal: true, state: 10, reason: 'non-modal-animation',
  });
  ui.mono(0, '메모');
  assert.equal(ui.view().mono, true);
  assert.equal(rop6TalentTapGate(ui.view()).blocking, false);
  assert.equal(rop6TalentTapGate({ alive: true, state: 9 }).nonModal, true, 'talk fade is non-modal');
  assert.equal(rop6TalentTapGate({ alive: true, state: 15 }).blocking, true, 'closing states block');
  assert.equal(rop6TalentTapGate({ alive: true, state: 7, tutorial: 15 }).blocking, true, 'Form 36 is modal');
  assert.equal(rop6TalentTapGate({ alive: true, state: 7, eventPaused: true }).blocking, true, 'host event pause is modal');
  assert.equal(rop6TalentTapGate(null).blocking, true);
});

test('P6-UI-27: QTE cut advances from opts.cut / frame tick and verdict data 18/21/25/26 paints', () => {
  const st = {
    window: { bound: 1000, step: 10, start: 300, span: 400 },
    pos: 300, dir: 1, phase: 1, inWindow: true, verdict: 0, frames: 3,
  };
  const role = (plan, name) => plan.ops.find((o) => o.role === name);
  assert.equal(role(planRoP6TimingWidget(st), 'bar').cut, 0, 'default loop data is a single cut');
  const authored = planRoP6TimingWidget(st, { cut: { bar: 3, track: 5, prompt: 7 } });
  assert.deepEqual([role(authored, 'bar').cut, role(authored, 'track').cut, role(authored, 'prompt').cut], [3, 5, 7]);
  const ticked = planRoP6TimingWidget(st, { tick: 7, cutCounts: { bar: 4, track: 5, prompt: 6 } });
  assert.deepEqual([role(ticked, 'bar').cut, role(ticked, 'track').cut, role(ticked, 'prompt').cut], [3, 2, 1]);
  const flat = planRoP6TimingWidget(st, { cut: 4 });
  assert.deepEqual([role(flat, 'bar').cut, role(flat, 'track').cut, role(flat, 'prompt').cut], [4, 4, 4]);
  assert.equal(authored.backdropAlpha, ROP6_QTE_BACKDROP_ALPHA);
  assert.equal(ROP6_QTE_BACKDROP_ALPHA, 0.8, 'FillAlphaRect(0x50) @0x1a9b5e is 80%, not 80/255');

  const win = planRoP6TimingWidget({ ...st, verdict: 1 });
  assert.equal(role(win, 'result').data, 18);
  assert.equal(role(win, 'marker').data, 25);
  assert.deepEqual(win.verdict, { kind: 'win', result: 18, marker: 25 });
  const lose = planRoP6TimingWidget({ ...st, verdict: 2 });
  assert.equal(role(lose, 'result').data, 21);
  assert.equal(role(lose, 'marker').data, 26);
  assert.deepEqual(lose.verdict, { kind: 'lose', result: 21, marker: 26 });
  const s225 = loadSet(225);
  for (const data of [18, 21, 25, 26]) assert.ok(s225.spriteDatas[data].cuts.length >= 1, `set 225 data ${data} has cuts`);
});

test('P6-UI-30: PassDecode renders *, strike/ball/miss digit banks and horizontal try-count digits', () => {
  const f42 = loadForm(41);
  const numRects = [0, 1, 2].map((i) => f42.rectOf(`m_pnlCurInputNum${i}`));
  const rowRects = Array.from({ length: 10 }, (_, i) => f42.rectOf(`m_pnlRecordArea${i}`));
  const tryArea = f42.rectOf('m_pnlTryCountArea');
  assert.deepEqual(numRects[0], { x: 313, y: 146, w: 53, h: 84 });
  assert.deepEqual(rowRects[1], { x: 246, y: 389, w: 127, h: 62 });
  assert.deepEqual(tryArea, { x: 433, y: 108, w: 132, h: 38 });
  assert.deepEqual(ROP6_PASSDECODE_MARK_BASES, { strike: 62, ball: 50, miss: 38, plain: 74 });

  // Attempt "184" against key "481": ball, strike, ball.
  const mg = createRoP6Minigame({ game: 'passDecode', keyText: '481', maxTries: 9, win: 27, lose: 0 });
  tickN(mg, 11);
  mg.state.keyPress(1);
  mg.state.keyPress(8);
  mg.state.keyPress(4);
  mg.state.enter();
  const snap = mg.state.read();
  assert.deepEqual(snap.attempts[0].results, ['ball', 'strike', 'ball']);
  const plan = planRoP6PassDecodeWidgets(snap, numRects, tryArea, rowRects, 41);
  const data = (key) => plan.sprites.find((s) => s.key === key).data;
  assert.equal(data('rec0_0'), 50 + 0, '1 is ball -> yellow bank 50');
  assert.equal(data('rec0_1'), 62 + 7, '8 is strike -> green bank 62');
  assert.equal(data('rec0_2'), 50 + 3, '4 is ball -> yellow bank 50');
  assert.equal(plan.sprites.find((s) => s.key === 'rec0_2').x, rowRects[0].x + 2 * 41);
  assert.ok(plan.specials.some((s) => s.kind === 'trycount' && s.str === '02/09'));

  // Attempt "*8#" against key "481": miss, strike, miss.
  const star = createRoP6Minigame({ game: 'passDecode', keyText: '481', maxTries: 9, win: 27, lose: 0 });
  tickN(star, 11);
  star.state.keyPress(10);
  star.state.keyPress(8);
  star.state.keyPress(11);
  const typed = star.state.read();
  const starPlan = planRoP6PassDecodeWidgets(typed, numRects, tryArea, rowRects, 41);
  assert.equal(starPlan.sprites.find((s) => s.key === 'in0').data, 21 + 10, "'*' uses data 31");
  assert.equal(starPlan.sprites.find((s) => s.key === 'in1').data, 21 + 7, "'8' uses data 28");
  assert.equal(starPlan.sprites.find((s) => s.key === 'in2').data, 21 + 11, "'#' uses data 32");
  star.state.enter();
  const starSnap = star.state.read();
  assert.deepEqual(starSnap.attempts[0].results, ['miss', 'strike', 'miss']);
  const starRows = planRoP6PassDecodeWidgets(starSnap, numRects, tryArea, rowRects, 41);
  assert.equal(starRows.sprites.find((s) => s.key === 'rec0_0').data, 38 + 10, '* miss -> 48');
  assert.equal(starRows.sprites.find((s) => s.key === 'rec0_1').data, 62 + 7, '8 strike -> 69');
  assert.equal(starRows.sprites.find((s) => s.key === 'rec0_2').data, 38 + 11, '# miss -> 49');

  // Horizontal try-count run: measured advances, centred inside the anchored box.
  const widths = { 82: 19, 83: 12, 84: 19, 85: 19, 86: 19, 87: 19, 88: 19, 89: 19, 90: 19, 91: 19, 92: 12 };
  const tc = planRop6PassDecodeTryCount('01/09', tryArea, (img) => ({ w: widths[img], h: 38 }));
  assert.equal(tc.width, 19 + 12 + 12 + 19 + 19);
  assert.ok(tc.x0 >= tryArea.x && tc.x0 + tc.width <= tryArea.x + tryArea.w, 'run stays inside m_pnlTryCountArea');
  for (let i = 1; i < tc.glyphs.length; i += 1) {
    assert.equal(tc.glyphs[i].x, tc.glyphs[i - 1].x + tc.glyphs[i - 1].w, 'glyphs advance by their own width');
  }
  assert.deepEqual(tc.glyphs.map((g) => g.ch), ['0', '1', '/', '0', '9']);
});
