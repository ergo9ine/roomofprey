/** RoP5 (Gray City) form-37 Jigsaw proofs (P5-C31, op240).
 *
 * Every expectation is derived from the guest bytes re-read this batch
 * (libmyst.original.arm32): Run @0x163df8, SetJigsowParam @0x163b7c,
 * __Update @0x16374c, __ChangeState @0x1635c8, _pnlProc__OnDraw
 * @0x163a41, _pnlCancelBtn__OnKeypress @0x163650, __DrawPuzzlePiece
 * @0x16345c. The shipped launchers are (row, success, cancel) =
 * (1,11,12) at block 27051 and (2,13,14) at blocks 68012/68016.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseRoP5Tables } from '../src/game/rop5/tables.js';
import { rop5UiSoundFromTable } from '../src/game/rop5/audio.js';
import {
  ROP5_JIGSOW_FORM,
  ROP5_JIGSOW_SNAP,
  ROP5_JIGSOW_SOUNDS,
  ROP5_JIGSOW_STATE,
  cancelRoP5Jigsow,
  createRoP5Jigsow,
  moveRoP5Jigsow,
  planRoP5Jigsow,
  pressRoP5Jigsow,
  releaseRoP5Jigsow,
  roP5JigsowFormGeometry,
  roP5JigsowPieceBox,
  roP5JigsowRow,
  roP5JigsowTargetBox,
  stepRoP5Jigsow,
  takeRoP5JigsowSounds,
} from '../src/ui/rop5/mg-jigsow.js';
import { parseRoP5Form } from '../src/ui/rop5/forms.js';
import {
  createRoP5Minigame,
  handleRoP5MinigameInput,
} from '../src/render/rop5/minigame.js';
import { createRoP5Session } from '../src/game/rop5/vm.js';
import { rop5DecodeScript } from '../src/game/rop5/boot.js';
import { minigameHost, readMinigameBytes, mgU16, mgU32 } from './helpers/rop5-minigame-host.js';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const XLSX = path.join(ROOT, 'public', 'assets5', 'blobs', 'xlsx.png', 'container.bin');
const tables = parseRoP5Tables(new Uint8Array(fs.readFileSync(XLSX)));

test('PlayUISoundFx @0x10f758 maps minigame UI ids through SET_31', () => {
  // Loader @0x18d1b0 installs SET_31 at +0x70; ldrsh/ldrsb/ldrh
  // @0x10f770-0x10f79a decode SOUND, channel, volume, and 0 -> one loop.
  for (const [ui, sound, vol] of [
    [37, 51, 100], [39, 47, 100], [40, 61, 100], [41, 37, 100],
    [42, 34, 100], [43, 35, 100], [44, 38, 100], [45, 37, 100],
    [56, 169, 100], [57, 48, 100], [58, 49, 100], [59, 37, 100],
    [60, 169, 100], [62, 88, 100], [63, 37, 100], [64, 39, 60],
    [65, 51, 100], [66, 88, 100], [67, 139, 100],
  ]) {
    assert.deepEqual(rop5UiSoundFromTable(tables, ui), {
      k: 'uiSound', id: sound, ch: 2, loop: 1, vol,
    });
  }
  assert.throws(() => rop5UiSoundFromTable(tables, 185), /outside SET_31/);
});
const BOARD = { x: 10, y: 20, w: 480, h: 360 }; // pieceW 120, pieceH 120 on 4x3

test('native hidden Cancel ignores INTRO; press wins over release in the same draw, then real pieces solve', async () => {
  assert.equal(cancelRoP5Jigsow(makeGame()).state, ROP5_JIGSOW_STATE.INTRO);
  const form = parseRoP5Form(readMinigameBytes('blobs/gameui.png/1_36.bin'), { formIndex: 36 });
  assert.ok(form.regOrder[8].idWord & 0x8000, 'Cancel authored hidden before ChangeState(0)');
  const router = { formOf: (id) => id === 37 ? form : null, stackOf: () => [], vmVerbs: () => [] };
  const { play } = await minigameHost(240, [...mgU32(0), ...mgU16(1506), ...mgU16(1507)], { router, rng: () => 0 });
  for (let i = 0; i < 12; i += 1) play.frame();
  const g = play.jigsowOf();
  const p = g.pieces[g.order.at(-1)];
  const box = roP5JigsowPieceBox(g, p);
  play.frame([
    { seq: 1, kind: 'touch', phase: 'press', x: box.x + 1, y: box.y + 1 },
    { seq: 2, kind: 'touch', phase: 'release', x: box.x + 1, y: box.y + 1 },
  ]);
  assert.equal(g.drag.id, p.id);
  assert.equal(p.state, 0, 'same-frame release was not a second __Update leg');
  play.frame([{ seq: 3, kind: 'touch', phase: 'release', x: box.x + 1, y: box.y + 1 }]);
  assert.ok(planRoP5Jigsow(g).ops.some((op) => op.role === 'jigsow-cancel' && op.sprite.setNo === 263 && op.x === 851));
  let seq = 4;
  while (g.order.length > 0) {
    const id = g.order.at(-1);
    const from = roP5JigsowPieceBox(g, g.pieces[id]);
    const target = roP5JigsowTargetBox(g, id);
    play.frame([{ seq: seq++, kind: 'touch', phase: 'press', x: from.x + 1, y: from.y + 1 }]);
    play.frame([{ seq: seq++, kind: 'touch', phase: 'moved', x: target.x + 1, y: target.y + 1 }]);
    play.frame([{ seq: seq++, kind: 'touch', phase: 'release', x: target.x + 1, y: target.y + 1 }]);
    assert.equal(g.pieces[id].state, 2);
  }
  for (let n = 0; n < 100 && !play.status().events.includes('jigsow:1506'); n += 1) play.frame();
  assert.ok(play.status().events.includes('jigsow:1506'));
});

const TRAY = { x: BOARD.x - 79, y: BOARD.y - 83, w: 710, h: 460 }; // id2 vs id3 deltas

function makeGame(overrides = {}) {
  return createRoP5Jigsow({
    tables,
    row: 2, // shipped block 68016 operands (2,13,14)
    success: 13,
    cancel: 14,
    board: BOARD,
    tray: TRAY,
    rand: () => 0,
    ...overrides,
  });
}

function toPlaying(game) {
  for (let i = 0; i < 20 && game.state !== ROP5_JIGSOW_STATE.PLAYING; i += 1) {
    stepRoP5Jigsow(game);
  }
  assert.equal(game.state, ROP5_JIGSOW_STATE.PLAYING);
  return game;
}

function solveTail(game) {
  // the stack is fully overlapped (rand 0): the tail-first press grabs
  // the TOPMOST piece = the tail of the unplaced list (native @0x163796)
  const id = game.order[game.order.length - 1];
  const piece = game.pieces[id];
  const box = roP5JigsowPieceBox(game, piece);
  pressRoP5Jigsow(game, box.x + 1, box.y + 1);
  assert.equal(game.drag?.id, id, `press grabs topmost piece ${id}`);
  const target = roP5JigsowTargetBox(game, id);
  moveRoP5Jigsow(game, target.x + 1, target.y + 1);
  releaseRoP5Jigsow(game);
  assert.equal(piece.state, 2, `piece ${id} snapped`);
  return id;
}

test('SET_28 rows decode like SetJigsowParam @0x163b7c (image u32@0, cols u8@4, rows u8@6)', () => {
  assert.deepEqual(roP5JigsowRow(tables, 0), { row: 0, image: 452, cols: 4, rows: 3, count: 12 });
  assert.deepEqual(roP5JigsowRow(tables, 1), { row: 1, image: 453, cols: 4, rows: 3, count: 12 });
  assert.deepEqual(roP5JigsowRow(tables, 2), { row: 2, image: 943, cols: 4, rows: 3, count: 12 });
  assert.deepEqual(roP5JigsowRow(tables, 3), { row: 3, image: 942, cols: 4, rows: 3, count: 12 });
  // rows 4+ carry image -1: no shipped launcher uses them, fail closed
  assert.throws(() => roP5JigsowRow(tables, 4), /mg-jigsow-bad-row/);
  assert.throws(() => roP5JigsowRow(tables, 99), /mg-jigsow-bad-row/);
});

test('board geometry: pieceW=w/cols, home cell col=id%cols row=id/cols (@0x1636e4)', () => {
  const game = makeGame();
  assert.equal(game.formId, ROP5_JIGSOW_FORM);
  assert.equal(game.formId, 37);
  assert.equal(game.image, 943);
  assert.equal(game.pieceW, 120);
  assert.equal(game.pieceH, 120);
  assert.deepEqual(roP5JigsowTargetBox(game, 0), { x: 10, y: 20, w: 120, h: 120, col: 0, row: 0 });
  assert.deepEqual(roP5JigsowTargetBox(game, 1), { x: 130, y: 20, w: 120, h: 120, col: 1, row: 0 });
  assert.deepEqual(roP5JigsowTargetBox(game, 4), { x: 10, y: 140, w: 120, h: 120, col: 0, row: 1 });
  assert.deepEqual(roP5JigsowTargetBox(game, 11), { x: 370, y: 260, w: 120, h: 120, col: 3, row: 2 });
  assert.equal(ROP5_JIGSOW_SNAP, 14); // cmp #0xe @0x16388e
});

test('scatter: (Rand() % ((size-piece)/16)) * 16 per axis, x then y, id order (@0x163bf2)', () => {
  // rangeX = (480-120)/16 = 22 (floor), rangeY = (360-120)/16 = 15
  const seq = [23, 16, 0, 0];
  let i = 0;
  const game = makeGame({ rand: () => seq[i++] });
  assert.equal(game.pieces[0].x, 16); // 23 % 22 = 1 -> 16
  assert.equal(game.pieces[0].y, 16); // 16 % 15 = 1 -> 16
  assert.equal(game.pieces[1].x, 0);
  assert.equal(game.pieces.length, 12);
  assert.deepEqual(game.order, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
});

test('a board rect is required (the native memcpy source is the mounted sprite)', () => {
  assert.throws(
    () => createRoP5Jigsow({ tables, row: 2, success: 13, cancel: 14 }),
    /mg-jigsow-board-required/,
  );
});

test('intro: ChangeState(3) black fade decays 100 -> 0, then play (state 0)', () => {
  const game = makeGame();
  assert.equal(game.state, ROP5_JIGSOW_STATE.INTRO);
  assert.equal(game.fade, 100);
  assert.equal(game.fadeColor, 0xff000000);
  for (let f = 0; f < 10; f += 1) stepRoP5Jigsow(game);
  assert.equal(game.fade, 0);
  assert.equal(game.state, ROP5_JIGSOW_STATE.INTRO); // gate is checked first
  stepRoP5Jigsow(game);
  assert.equal(game.state, ROP5_JIGSOW_STATE.PLAYING);
});

test('press scans tail-first (topmost), raises it, plays sound 42; a press clears the grab', () => {
  const game = toPlaying(makeGame()); // every piece scattered to (0,0)
  pressRoP5Jigsow(game, BOARD.x + 1, BOARD.y + 1);
  assert.equal(game.drag.id, 11); // tail of the list = drawn on top (@0x163796)
  assert.equal(game.order[game.order.length - 1], 11); // raised to back
  assert.deepEqual(takeRoP5JigsowSounds(game), [ROP5_JIGSOW_SOUNDS.GRAB]);
  assert.equal(ROP5_JIGSOW_SOUNDS.GRAB, 42);
  // a second press restarts the grab decision ([0xdc]=0 @0x163788): an
  // empty point leaves NO drag (a stuck drag can always be recovered)
  pressRoP5Jigsow(game, BOARD.x + BOARD.w + 50, BOARD.y + BOARD.h + 50);
  assert.equal(game.drag, null);
});

test('drag clamps to the tray and a fling loses the grab; release within 14px snaps', () => {
  const game = toPlaying(makeGame());
  const piece = game.pieces[11]; // topmost of the stack
  const box0 = roP5JigsowPieceBox(game, piece);
  pressRoP5Jigsow(game, box0.x + 1, box0.y + 1);
  assert.equal(game.drag.id, 11);
  // fling far past the tray: clamped to tray-piece (511,257 rel), and the
  // touch outside the clamped piece clears the grab (@0x1639c4-@0x163a08)
  moveRoP5Jigsow(game, 2000, 2000);
  assert.equal(piece.x, 511);
  assert.equal(piece.y, 257);
  assert.equal(game.drag, null);
  releaseRoP5Jigsow(game); // no drag: nothing snaps, the piece lies there
  assert.equal(piece.state, 0);
  assert.ok(game.order.includes(11));
  // near drop: 10px off home on both axes snaps home exactly (sound 43)
  const box1 = roP5JigsowPieceBox(game, piece);
  pressRoP5Jigsow(game, box1.x + 1, box1.y + 1);
  const target = roP5JigsowTargetBox(game, 11);
  moveRoP5Jigsow(game, target.x + 11, target.y + 11);
  releaseRoP5Jigsow(game);
  assert.equal(piece.state, 2);
  assert.equal(piece.x, target.x - BOARD.x);
  assert.equal(piece.y, target.y - BOARD.y);
  assert.ok(!game.order.includes(11));
  assert.ok(takeRoP5JigsowSounds(game).includes(ROP5_JIGSOW_SOUNDS.SNAP));
  assert.equal(ROP5_JIGSOW_SOUNDS.SNAP, 43);
});

test('placed alpha: state 2 -> 100 (state 3) -> 0 (state 1 locked) @0x16345c', () => {
  const game = toPlaying(makeGame());
  const id = solveTail(game);
  for (let f = 0; f < 10; f += 1) stepRoP5Jigsow(game);
  assert.equal(game.pieces[id].state, 3);
  assert.equal(game.pieces[id].alpha, 100);
  for (let f = 0; f < 10; f += 1) stepRoP5Jigsow(game);
  assert.equal(game.pieces[id].state, 1);
  assert.equal(game.pieces[id].alpha, 0);
});

test('solving all 12 pieces fires the success id 13 through states 1 -> 2 -> 4', () => {
  const game = toPlaying(makeGame());
  while (game.order.length > 0) solveTail(game);
  assert.equal(game.state, ROP5_JIGSOW_STATE.COMPLETE);
  assert.equal(game.armedId, 13); // [0xf4]=[0xec] @0x163602
  // state 1: glow 0 -> 100 over 10 frames, gate on the 11th
  for (let f = 0; f < 10; f += 1) stepRoP5Jigsow(game);
  assert.equal(game.glow, 100);
  assert.equal(game.fade, 50);
  stepRoP5Jigsow(game);
  assert.equal(game.state, ROP5_JIGSOW_STATE.SETTLE);
  assert.ok(takeRoP5JigsowSounds(game).includes(ROP5_JIGSOW_SOUNDS.COMPLETE));
  assert.equal(ROP5_JIGSOW_SOUNDS.COMPLETE, 44);
  // state 2: decay while glow > 0 (10 frames), then a 31-frame wait
  for (let f = 0; f < 10; f += 1) stepRoP5Jigsow(game);
  assert.equal(game.glow, 0);
  assert.equal(game.fade, 0);
  for (let f = 0; f < 30; f += 1) stepRoP5Jigsow(game);
  assert.equal(game.state, ROP5_JIGSOW_STATE.SETTLE);
  stepRoP5Jigsow(game);
  assert.equal(game.state, ROP5_JIGSOW_STATE.EXIT);
  // state 4: black fade 0 -> 100 over 10 frames, fire on the 11th
  for (let f = 0; f < 10; f += 1) stepRoP5Jigsow(game);
  assert.equal(game.finished, false);
  stepRoP5Jigsow(game);
  assert.equal(game.finished, true);
  assert.equal(game.fired, 13); // RunEventScript([0xf4]) @0x163b52, relative id
});

test('cancel ACT3 arms the cancel id 14, sound 45, exits through state 4', () => {
  const game = toPlaying(makeGame());
  cancelRoP5Jigsow(game);
  assert.equal(game.state, ROP5_JIGSOW_STATE.EXIT);
  assert.equal(game.armedId, 14); // [0xf4]=[0xf0] @0x163686
  assert.deepEqual(takeRoP5JigsowSounds(game), [ROP5_JIGSOW_SOUNDS.CANCEL]);
  assert.equal(ROP5_JIGSOW_SOUNDS.CANCEL, 45);
  for (let f = 0; f < 11; f += 1) stepRoP5Jigsow(game);
  assert.equal(game.finished, true);
  assert.equal(game.fired, 14);
});

test('cancel is dead after completion (ChangeState(1) disables [0xa4] @0x1635f2)', () => {
  const game = toPlaying(makeGame());
  while (game.order.length > 0) solveTail(game);
  assert.equal(game.state, ROP5_JIGSOW_STATE.COMPLETE);
  cancelRoP5Jigsow(game); // ignored: the solved puzzle still fires 13
  assert.equal(game.state, ROP5_JIGSOW_STATE.COMPLETE);
  assert.equal(game.armedId, 13);
  for (let f = 0; f < 80 && !game.finished; f += 1) stepRoP5Jigsow(game);
  assert.equal(game.fired, 13);
});

test('form geometry: board/tray/cancel from shipped set 36, centre-resolved', () => {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'gameui.png', '1_36.bin')));
  const form = parseRoP5Form(bytes, { formIndex: 36 });
  const geom = roP5JigsowFormGeometry(form, 960, 640);
  assert.deepEqual(geom.board, { x: 200, y: 169, w: 548, h: 300 }); // Panel id3
  assert.deepEqual(geom.tray, { x: 121, y: 86, w: 710, h: 460 }); // Panel id2
  assert.deepEqual(geom.cancel, { x: 850, y: 0, w: 110, h: 110 }); // Panel id9
  const game = createRoP5Jigsow({ tables, row: 2, success: 13, cancel: 14, board: geom.board, tray: geom.tray, rand: () => 0 });
  assert.equal(game.pieceW, 137); // 548/4
  assert.equal(game.pieceH, 100); // 300/3
});

test('plan draws placed pieces before unplaced, fade last (@0x163a41)', () => {
  const fresh = planRoP5Jigsow(makeGame()); // BG dim first, intro fade last
  assert.equal(fresh.ops[0].kind, 'jigsow-dim');
  assert.equal(fresh.ops[0].alpha, 0.5); // fill alpha 0x32 @0x163156
  assert.equal(fresh.ops[fresh.ops.length - 1].kind, 'jigsow-fade');
  assert.equal(fresh.ops[fresh.ops.length - 1].alpha, 1);
  const game = toPlaying(makeGame());
  const snapped = solveTail(game);
  stepRoP5Jigsow(game); // piece alpha 0 -> 10: base stays opaque + glow pass
  const plan = planRoP5Jigsow(game);
  const pieceOps = plan.ops.filter((o) => o.kind === 'jigsow-piece');
  assert.equal(pieceOps.length, 12);
  assert.equal(pieceOps[0].id, snapped); // placed array leg first
  assert.equal(pieceOps[0].image, 943);
  assert.equal(pieceOps[0].alpha, 1); // opaque base @0x1634fe, never a fade-in
  const glow = plan.ops.find((o) => o.kind === 'jigsow-glow' && o.id === snapped);
  assert.ok(glow, 'additive glow pass present after a snap');
  assert.equal(glow.blend, 0x400); // @0x163560
  assert.equal(glow.alpha, 0.1);
  // fade is 0 while playing: the fore layer draws nothing (@0x163176)
  assert.equal(plan.ops.filter((o) => o.kind === 'jigsow-fade').length, 0);
});

test('VM: shipped block 68016 parks on minigame-jigsow (2,13,14); S01 verb fires the band block', { timeout: 120000 }, () => {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'script000.png', 'container.bin')));
  const { streams } = rop5DecodeScript(bytes, { decompress: decompressLzmaAlone });
  const driveToJigsow = () => {
    const s = createRoP5Session({
      chunks: streams, rng: () => 0x12345678,
      // This VM-only host mounts no type-1 UI; native RunEventScript's
      // FindFormWithType(1) gate therefore takes its immediate fire leg.
      gameState: { isFormType1Open: () => false },
    });
    s.fireBlock(68016);
    for (let i = 0; i < 40; i += 1) {
      s.tick(1000 + i * 16);
      const w = s.waits();
      if (w.includes('minigame-jigsow')) return s;
      if (w.includes('text')) s.advanceText();
      else if (w.includes('fadestate')) s.resolveFadeState();
    }
    throw new Error('68016 never reached the jigsow park');
  };
  const pumpResult = (s, from) => {
    for (let i = 0; i < 8; i += 1) {
      s.tick(from + i * 16);
      if (s.state().block !== 68016) break;
    }
  };
  // success leg: relative 13 + band 68000 -> block 68013 (RunEventScript @0x150f0e)
  const ok = driveToJigsow();
  assert.deepEqual(ok.takeEvents().find((e) => e.k === 'minigame' && e.op === 240).params, { p0: 2, p1: 13, p2: 14 });
  ok.loadDefOffset(68000, false);
  ok.resolveMinigameJigsow(13);
  pumpResult(ok, 2000);
  assert.equal(ok.state().block, 68013);
  // the band add ignores the offset WRITE lock (@0x150f0e reads [state+0x20]
  // only): an op76-style locked arm still lands on 68013 (audit codex A-02)
  const locked = driveToJigsow();
  locked.loadDefOffset(68000, true);
  locked.resolveMinigameJigsow(13);
  pumpResult(locked, 2500);
  assert.equal(locked.state().block, 68013);
  // cancel leg: relative 14 -> block 68014, and a bare release never fires
  const no = driveToJigsow();
  no.loadDefOffset(68000, false);
  no.resolveMinigameJigsow(null);
  assert.equal(no.tick(3000).state, 'done'); // released with NO fire (blt @0x163b40)
  const cx = driveToJigsow();
  cx.loadDefOffset(68000, false);
  cx.resolveMinigameJigsow(14);
  pumpResult(cx, 4000);
  assert.equal(cx.state().block, 68014);
});

test('factory: createRoP5Minigame jigsow is live and input routes to it', () => {
  const game = createRoP5Minigame('jigsow', {
    tables, row: 2, success: 13, cancel: 14, board: BOARD, rand: () => 0,
  });
  assert.equal(game.kind, 'jigsow');
  assert.equal(game.image, 943);
  const byOp = createRoP5Minigame(240, {
    tables, row: 1, success: 11, cancel: 12, board: BOARD, rand: () => 0,
  });
  assert.equal(byOp.image, 453); // shipped block 27051 operands (1,11,12)
  toPlaying(game);
  const box = roP5JigsowPieceBox(game, game.pieces[0]);
  handleRoP5MinigameInput(game, { type: 'press', x: box.x + 1, y: box.y + 1 });
  assert.equal(game.drag.id, 11); // stacked: tail-first grabs the topmost
  handleRoP5MinigameInput(game, { type: 'cancel' });
  assert.equal(game.fired, null);
  assert.equal(game.state, ROP5_JIGSOW_STATE.EXIT);
});
