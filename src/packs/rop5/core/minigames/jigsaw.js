/** RoP5 (Gray City) form-37 Jigsaw controller (op240, P5-C31).
 *
 * Native ground (guest libmyst.original.arm32, re-read this batch):
 * - Dispatch: `cmp r6,#0xf0 @0x1135d4 -> b.w Jigsow::Run @0x163df8`;
 *   Run shows form 37 (`movs r1,#0x25 @0x163e0c`) and tail-calls
 *   `SetJigsowParam(row, success, cancel) @0x163b7c`.
 * - SetJigsowParam stores [0xec]=success, [0xf0]=cancel, then reads the
 *   SET_28 row (GameUtilXls field 0x64, stride 8): image u32@0,
 *   cols u8@4 -> [0xb6], rows u8@6 -> [0xb7], count=cols*rows -> [0xb4].
 *   Shipped rows 0..3 are (452,4,3), (453,4,3), (943,4,3), (942,4,3).
 * - The board rect {x,y,w,h} is memcpy'd from the host sprite +0x1c to
 *   [0xbc..0xcb]; pieceW = w/cols, pieceH = h/rows (idiv @0x2521b8) land
 *   at [0xcc]/[0xce]. Pieces scatter with rangeX=(w-pieceW)>>4 and
 *   rangeY=(h-pieceH)>>4: x=(Rand() % rangeX)*16, y likewise (uidivmod
 *   @0x252198, cflRandom::Rand @0x1c1b30), board-relative, id order.
 * - Home cell of piece id (__GetPuzzleCollisionArea @0x1636e4):
 *   col=id%cols (idivmod @0x252294), row=id/cols; box is
 *   origin+(col*pieceW, row*pieceH) at pieceW x pieceH. The piece box
 *   (__GetPieceCollisionArea @0x1636bc) is origin+piece pos, same size.
 * - Drag (__Update @0x16374c, state 0 only): a press clears the grab
 *   ([0xdc]=0 @0x163788) and scans the unplaced list TAIL-first (prev
 *   links @0x163796 — the topmost drawn piece), records the grab offsets
 *   [0xe0]/[0xe2], plays sound 42 and raises the piece to the list back;
 *   the move clamps to the TRAY panel ([0x88]+0x1c) and drops the grab
 *   when the touch leaves the clamped piece (@0x1639c4); a release snaps when |dx|<=14 and |dy|<=14 between
 *   the piece box and its home box (@0x16388e): the piece locks
 *   (state 2, sound 43) and leaves the unplaced list; an empty list
 *   enters state 1. A missed drop leaves the piece where it lies.
 * - States (__ChangeState @0x1635c8, TBB 03 0a 17 25 2d; frame driver
 *   _pnlProc__OnDraw @0x163a41, TBB 02 1d 40 50 on state-1): Run ends in
 *   state 3 (black fade 100, decays -10/frame, then state 0 = play);
 *   state 1 ramps glow [0xd1] to 100 (+10) and fade [0xe8] to 50 (+5),
 *   then state 2 (sound 44) decays both -10 while glow>0 and waits 31
 *   frames into state 4; state 4 ramps the black fade to 100 and fires
 *   RunEventScript([0xf4]) @0x150ea4 before SetDead(1) @0x1a0634.
 *   Cancel (ACT3 @0x163666) arms [0xf4]=[0xf0], enters state 4 and
 *   plays sound 45. Sounds: grab 42, snap 43, complete 44, cancel 45
 *   (PlayUISoundFx @0x10f758).
 * - Placed-piece alpha (__DrawPuzzlePiece @0x16345c): state 2 fades
 *   +10/frame to 100, becomes state 3, fades -10/frame to 0, becomes
 *   state 1 (locked). The fired id is RELATIVE; the script host adds
 *   its band (RunEventScript @0x150f0e) when it fires the block.
 *
 * The board/tray rects come from the shipped form (element +0x1c,
 * `roP5JigsowFormGeometry`); the Rand stream is an injected seam — the
 * native reseeds cflRandom per Run (Srand @0x1c1bd8, tick-seeded
 * WELL512), which is NOT modelled, so scatter positions are a seam,
 * never a parity claim. Without a board the module refuses by name.
 *
 * @module ui/rop5/mg-jigsow
 */
import { rop5UiError } from '../errors.js';
import { roP5MinigameLayout, roP5MinigameSprite } from './form.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../sprite-anim.js';

const JIGSOW_CANCEL_CUTS = Object.freeze({ 0: 20, 1: 7, 2: 13, 4: 1 });

function jigsawCutIndex(data, dataIdx, frames) {
  const ticks = Number.isFinite(frames) ? Math.max(0, Math.trunc(frames)) : 0;
  if (dataIdx === 0) return ticks % 20; // SET_263:0 static 20-cut idle loop
  const cutData = data?.cuts?.length
    ? (data.cutCount ? data : { ...data, cutCount: data.cuts.length })
    : null;
  if (cutData) {
    const cycle = cutData.cuts.reduce((sum, cut) => sum + (Number.isFinite(cut?.duration) ? cut.duration : 0) + 1, 0);
    let anim = freshRoP5Anim(dataIdx);
    const steps = cycle > 0 ? ticks % cycle : 0;
    for (let i = 0; i < steps; i += 1) anim = describeRoP5NextCut(cutData, anim).state;
    if (Number.isInteger(anim.cutIdx)) return Math.min(anim.cutIdx, cutData.cutCount - 1);
  }
  const count = JIGSOW_CANCEL_CUTS[dataIdx] ?? 1;
  return count > 0 ? ticks % count : 0;
}

function jigsawSet263Set(geometry) {
  const sets = geometry ? geometry.sets : null;
  if (sets && sets[263]) return sets[263];
  const raw = geometry ? geometry.cutData : null;
  if (raw && raw.spriteDatas) return raw;
  if (raw && raw[263]) return raw[263];
  if (geometry && geometry.setNo === 263) return geometry.set;
  return null;
}

function jigsawSet263Data(game, dataIdx) {
  const geometry = game ? game.geometry : null;
  const set = jigsawSet263Set(geometry);
  if (set && set.spriteDatas) return set.spriteDatas[dataIdx] ?? null;
  if (Array.isArray(set)) return set[dataIdx] ?? null;
  if (set && set.cuts) return set;
  const cut = game ? game.cutData : null;
  const direct = typeof cut === 'function' ? cut(263, dataIdx) : cut;
  if (direct && direct.spriteDatas) return direct.spriteDatas[dataIdx] ?? null;
  if (Array.isArray(direct)) return direct[dataIdx] ?? null;
  return null;
}

function jigsawCancelRect(game) {
  const geometry = game?.geometry;
  return geometry?.cancel ?? geometry?.cancelRect
    ?? geometry?.layout?.reg?.[8] ?? geometry?.layout?.reg?.[4] ?? null;
}

function jigsawRectHit(rect, x, y) {
  return !!rect && Number.isFinite(x) && Number.isFinite(y)
    && x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

function jigsawCancelDataIdx(game) {
  if (game.cancelPressed === true) return 4;
  if (game.closing === true || game.state === ROP5_JIGSOW_STATE.EXIT) return 2;
  if (game.opening === true || game.state === ROP5_JIGSOW_STATE.INTRO) return 1;
  return 0;
}

function jigsawCancelOp(game) {
  const geometry = game?.geometry;
  if (!geometry?.layout?.rects && !geometry?.layout?.reg && !geometry?.cancel && !geometry?.cancelRect) return null;
  if (game.state === ROP5_JIGSOW_STATE.COMPLETE || game.state === ROP5_JIGSOW_STATE.SETTLE) return null;
  const rect = geometry?.layout?.reg?.[4] ?? jigsawCancelRect(game);
  if (!rect) return null;
  const dataIdx = jigsawCancelDataIdx(game);
  const frames = game.stateFrames ?? game.frames ?? 0;
  const cutIdx = jigsawCutIndex(jigsawSet263Data(game, dataIdx), dataIdx, frames);
  return roP5MinigameSprite(263, dataIdx, cutIdx, rect.x, rect.y, 'jigsow-cancel');
}

function beginJigsawFrame(game) {
  game.frames = Number.isFinite(game.frames) ? game.frames + 1 : 1;
}

function finishJigsawFrame(game, prevState) {
  if (game.state === prevState) {
    game.stateFrames = Number.isFinite(game.stateFrames) ? game.stateFrames + 1 : 1;
  } else {
    game.stateFrames = 0;
  }
}

export const ROP5_JIGSOW_FORM = 37; // cBaseFormMiniGame_JigsowPuzzle::ID @0x2b60a0
export const ROP5_JIGSOW_RUN = 0x163df8; // cMiniGame_JigsowPuzzle::Run CODE
export const ROP5_JIGSOW_SNAP = 14; // @0x16388e cmp #0xe on both axes
export const ROP5_JIGSOW_STATE = Object.freeze({
  PLAYING: 0, // drag live, touch enabled (ChangeState(0) arm)
  COMPLETE: 1, // all placed; glow/fade ramp (ChangeState(1) arm)
  SETTLE: 2, // decay + 31-frame wait (ChangeState(2) arm, sound 44)
  INTRO: 3, // entry fade-out from Run (ChangeState(3) arm)
  EXIT: 4, // fade to black, fire + SetDead (ChangeState(4) arm)
});
export const ROP5_JIGSOW_SOUNDS = Object.freeze({
  GRAB: 42, // @0x1637fc PlayUISoundFx(0x2a) on press-grab
  SNAP: 43, // @0x163908 PlayUISoundFx(0x2b) on snap
  COMPLETE: 44, // @0x163622 PlayUISoundFx(0x2c) on ChangeState(2)
  CANCEL: 45, // @0x163690 PlayUISoundFx(0x2d) on cancel ACT3
});

const fail = (kind, message) => {
  throw rop5UiError(kind, message);
};
const s32 = (v) => v | 0;

/**
 * Decode one SET_28 row the way SetJigsowParam @0x163b7c reads it:
 * image u32@0, cols u8@4, rows u8@6 (stride 8). Fail-closed on rows the
 * shipped launchers never use (out of range, empty image, empty grid).
 * @param {object} tables parseRoP5Tables result
 * @param {number} row op240 first operand (u32@8)
 * @returns {{row:number, image:number, cols:number, rows:number, count:number}}
 */
export function roP5JigsowRow(tables, row) {
  const sheet = tables?.sheets?.SET_28;
  if (!sheet || !Number.isInteger(row) || row < 0 || row >= sheet.count) {
    fail('mg-jigsow-bad-row', `SET_28 row ${String(row)} outside 0..${sheet ? sheet.count - 1 : -1} (SetJigsowParam @0x163b7c)`);
  }
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const at = row * sheet.stride;
  const image = dv.getInt32(at, true);
  const cols = dv.getUint8(at + 4);
  const rows = dv.getUint8(at + 6);
  if (image < 0 || cols < 1 || rows < 1) {
    fail('mg-jigsow-bad-row', `SET_28 row ${row} has image ${image}, grid ${cols}x${rows} (no shipped launcher uses it)`);
  }
  return { row, image, cols, rows, count: cols * rows };
}

function checkBoard(board, cols, rows) {
  if (!board || !['x', 'y', 'w', 'h'].every((k) => Number.isInteger(board[k]))) {
    fail('mg-jigsow-board-required', 'a board rect {x,y,w,h} from the mounted sprite (+0x1c @0x163bbc) is required');
  }
  const pieceW = Math.trunc(board.w / cols);
  const pieceH = Math.trunc(board.h / rows);
  if (pieceW < 1 || pieceH < 1) {
    fail('mg-jigsow-board-required', `board ${board.w}x${board.h} is too small for a ${cols}x${rows} grid (SetJigsowParam @0x163b7c)`);
  }
  return { board: { x: board.x, y: board.y, w: board.w, h: board.h }, pieceW, pieceH };
}

/**
 * Form-37 geometry from the shipped gameui blob (set 36, parseRoP5Form):
 * the board is registered element [0x8c] = Panel id3 (authored
 * -280,-151,548x300), the drag tray is [0x88] = Panel id2 (-359,-234,
 * 710x460) and the CancelBtn is Panel id9 (110x110 at the form origin).
 * Negative authored coords are centre offsets in the runtime rect
 * (+0x1c): placed = (surfW/2 + x, surfH/2 + y) — on 960x640 the board
 * lands at (200,169), pieces 137x100, exactly the native Run geometry.
 * @param {object} form parseRoP5Form result for form 37
 * @returns {{board:object, tray:object, cancel:(object|null)}}
 */
export function roP5JigsowFormGeometry(form, surfW, surfH) {
  if (!form || !Array.isArray(form.children)) {
    fail('mg-jigsow-board-required', 'parsed form 37 (gameui set 36) is required for the board rect');
  }
  const layout = roP5MinigameLayout(form, surfW, surfH);
  const flat = [];
  const walk = (c, ox, oy) => {
    flat.push({ c, x: ox + (c.x | 0), y: oy + (c.y | 0) });
    for (const ch of c.children ?? []) walk(ch, ox + (c.x | 0), oy + (c.y | 0));
  };
  for (const c of form.children) walk(c, 0, 0);
  const place = (f) => f ? layout.rects.get(f.c) : null;
  const boardF = flat.find((f) => f.c.id16 === 3); // [0x8c] Panel id3
  if (!boardF) fail('mg-jigsow-board-required', 'form 37 has no Panel id3 board ([0x8c]+0x1c @0x163bbc)');
  const board = place(boardF);
  return {
    board,
    form, layout,
    tray: place(flat.find((f) => f.c.id16 === 2)) ?? { ...board }, // [0x88] Panel id2
    cancel: place(flat.find((f) => f.c.id16 === 9)), // CancelBtn Panel id9
  };
}

/**
 * Create the form-37 game (Run + SetJigsowParam). `opts`:
 *   row/success/cancel — the three op240 operands (relative script ids);
 *   tables + row, or rowData from roP5JigsowRow; board {x,y,w,h};
 *   rand — uint32 source mirroring cflRandom::Rand @0x1c1b30 (injected;
 *   the process stream itself stays the host's). Ends in INTRO state,
 *   exactly like the native ChangeState(3) tail @0x163cca.
 */
export function createRoP5Jigsow(opts = {}) {
  const info = opts.rowData ?? roP5JigsowRow(opts.tables, opts.row ?? 0);
  const { board, pieceW, pieceH } = checkBoard(opts.board, info.cols, info.rows);
  // Drag fence: the native move leg clamps to the TRAY panel ([0x88]+0x1c,
  // form element id2), not the board ([0x8c]+0x1c, id3) @0x163956. The host
  // supplies it with the board; a bare-board host keeps pieces on the board.
  const tray = opts.tray && ['x', 'y', 'w', 'h'].every((k) => Number.isInteger(opts.tray[k]))
    ? { x: opts.tray.x, y: opts.tray.y, w: opts.tray.w, h: opts.tray.h }
    : { ...board };
  // Rand seam (NOT parity): the native reseeds cflRandom per Run (Srand
  // @0x1c1bd8, tick-seeded WELL512) — unmodelled; hosts inject their stream.
  const rand = typeof opts.rand === 'function' ? opts.rand : () => (Math.random() * 0x100000000) >>> 0;
  const rangeX = Math.floor((board.w - pieceW) / 16); // (w-pieceW)>>4 @0x163bf2
  const rangeY = Math.floor((board.h - pieceH) / 16); // (h-pieceH)>>4 @0x163c0e
  const scatter = (range) => (range > 0 ? ((rand() >>> 0) % range) * 16 : 0); // uidivmod @0x252198
  const pieces = [];
  for (let id = 0; id < info.count; id += 1) {
    pieces.push({ id, state: 0, alpha: 0, x: scatter(rangeX), y: scatter(rangeY) });
  }
  return {
    kind: 'jigsow',
    formId: ROP5_JIGSOW_FORM,
    row: info.row,
    image: info.image,
    cols: info.cols,
    rows: info.rows,
    count: info.count,
    board,
    tray, // [0x88]+0x1c drag fence (form element id2)
    pieceW, // [0xcc]
    pieceH, // [0xce]
    pieces, // stPuzzlePiece array [0xb0]: {id, state(+2), alpha(+3), x(+8), y(+0xa)}
    order: pieces.map((p) => p.id), // unplaced list [0xd4], draw/drag order
    drag: null, // stPuzzlePiece* [0xdc] + grab offsets [0xe0]/[0xe2]
    state: ROP5_JIGSOW_STATE.INTRO, // s8 [0xd0]
    glow: 0, // s8 [0xd1]
    fade: 100, // s16 [0xe8], armed by ChangeState(3)
    fadeColor: 0xff000000, // s32 [0xe4]
    waitFrames: 0, // u16 [0xea]
    successId: s32(opts.success ?? -1), // s32 [0xec]
    cancelId: s32(opts.cancel ?? -1), // s32 [0xf0]
    armedId: -1, // s32 [0xf4]: the id state 4 fires
    fired: null, // RunEventScript id once state 4 completes (relative)
    finished: false, // SetDead(1) @0x1a0634 reached
    sounds: [], // PlayUISoundFx ids queued for the host to play
    geometry: opts.geometry ?? null,
    cancelPressed: false,
    cancelDown: false,
    opening: false,
    closing: false,
    frames: 0,
    stateFrames: 0,
    cutData: opts.cutData ?? null,
  };
}

/** Home box of a piece (__GetPuzzleCollisionArea @0x1636e4), absolute. */
export function roP5JigsowTargetBox(game, id) {
  const col = id % game.cols; // idivmod remainder @0x252294
  const row = Math.trunc(id / game.cols); // idiv quotient @0x2521b8
  return {
    x: game.board.x + col * game.pieceW,
    y: game.board.y + row * game.pieceH,
    w: game.pieceW,
    h: game.pieceH,
    col,
    row,
  };
}

/** Live box of a piece (__GetPieceCollisionArea @0x1636bc), absolute. */
export function roP5JigsowPieceBox(game, piece) {
  return { x: game.board.x + piece.x, y: game.board.y + piece.y, w: game.pieceW, h: game.pieceH };
}

function changeState(game, next, sound) {
  game.state = next;
  game.stateFrames = 0;
  game.opening = next === ROP5_JIGSOW_STATE.INTRO;
  game.closing = next === ROP5_JIGSOW_STATE.EXIT;
  game.cancelPressed = false;
  game.cancelDown = false;
  if (next === ROP5_JIGSOW_STATE.COMPLETE) {
    game.armedId = game.successId; // [0xf4]=[0xec] @0x163602
    game.fadeColor = -1; // @0x163606
    game.fade = 0; // @0x163642
  } else if (next === ROP5_JIGSOW_STATE.SETTLE) {
    game.fade = 50; // strh 0x32 [0xe8] @0x16360e
    game.waitFrames = 0; // @0x163618
    game.sounds.push(ROP5_JIGSOW_SOUNDS.COMPLETE); // sound 44 @0x16361c
  } else if (next === ROP5_JIGSOW_STATE.INTRO) {
    game.fadeColor = 0xff000000; // @0x163628
    game.fade = 100; // @0x163632
  } else if (next === ROP5_JIGSOW_STATE.EXIT) {
    game.fadeColor = 0xff000000; // @0x163638
    game.fade = 0; // @0x16363e
  }
  if (sound != null) game.sounds.push(sound);
  return game;
}

/** Press (__Update press leg @0x163784): the scan walks the unplaced list
 * tail-first (prev links from the head sentinel @0x163796/@0x163a18), so
 * the TOPMOST drawn piece wins; every press clears the old grab first
 * (str [0xdc]=0 @0x163788) and rescans. */
export function pressRoP5Jigsow(game, tx, ty) {
  if (!game || game.finished) return game;
  const cancelHit = jigsawRectHit(jigsawCancelRect(game), tx, ty);
  game.cancelDown = cancelHit;
  game.cancelPressed = cancelHit;
  if (game.state !== ROP5_JIGSOW_STATE.PLAYING) return game;
  game.drag = null; // [0xdc]=0 @0x163788: a press always restarts the grab
  if (cancelHit) return game;
  for (let i = game.order.length - 1; i >= 0; i -= 1) {
    const id = game.order[i];
    const piece = game.pieces[id];
    const box = roP5JigsowPieceBox(game, piece);
    if (tx >= box.x && tx < box.x + box.w && ty >= box.y && ty < box.y + box.h) {
      game.drag = { id, dx: tx - box.x, dy: ty - box.y }; // [0xdc]/[0xe0]/[0xe2]
      game.order = [...game.order.filter((o) => o !== id), id]; // raise to back @0x163826
      game.sounds.push(ROP5_JIGSOW_SOUNDS.GRAB); // sound 42 @0x1637fc
      return game;
    }
  }
  return game;
}

/** Drag (__Update move leg @0x163916): follow the touch, clamped to the
 * TRAY rect ([0x88]+0x1c @0x163956, board-relative), then the native
 * post-clamp check @0x1639c4: touch still inside the clamped piece ->
 * grab offsets rewritten; touch outside -> drag cleared (no snap). */
export function moveRoP5Jigsow(game, tx, ty) {
  if (!game) return game;
  const cancelHit = jigsawRectHit(jigsawCancelRect(game), tx, ty);
  if (game.cancelDown === true) game.cancelPressed = cancelHit;
  else if (game.cancelPressed === true && !cancelHit) game.cancelPressed = false;
  if (!game.drag || game.state !== ROP5_JIGSOW_STATE.PLAYING) return game;
  const piece = game.pieces[game.drag.id];
  const lowX = game.tray.x - game.board.x;
  const lowY = game.tray.y - game.board.y;
  const highX = lowX + Math.max(game.tray.w - game.pieceW, 0);
  const highY = lowY + Math.max(game.tray.h - game.pieceH, 0);
  piece.x = Math.min(Math.max(tx - game.drag.dx - game.board.x, lowX), highX);
  piece.y = Math.min(Math.max(ty - game.drag.dy - game.board.y, lowY), highY);
  const box = roP5JigsowPieceBox(game, piece);
  if (tx >= box.x && tx < box.x + box.w && ty >= box.y && ty < box.y + box.h) {
    game.drag.dx = tx - box.x; // grab offsets follow the clamped piece
    game.drag.dy = ty - box.y;
  } else {
    game.drag = null; // [0xdc]=0 @0x163a08: the fling drops the grab
  }
  return game;
}

/** Release (__Update release leg @0x163844): snap within 14px or stay. */
export function releaseRoP5Jigsow(game) {
  if (!game) return game;
  game.cancelPressed = false;
  game.cancelDown = false;
  if (!game.drag) return game;
  const piece = game.pieces[game.drag.id];
  game.drag = null; // [0xdc]=0 @0x163a08 on every release outcome
  if (game.state !== ROP5_JIGSOW_STATE.PLAYING) return game;
  const box = roP5JigsowPieceBox(game, piece);
  const target = roP5JigsowTargetBox(game, piece.id);
  const dx = Math.abs(box.x - target.x);
  const dy = Math.abs(box.y - target.y);
  if (dx > ROP5_JIGSOW_SNAP || dy > ROP5_JIGSOW_SNAP) return game; // stays put
  piece.x = target.x - game.board.x; // @0x1638f6
  piece.y = target.y - game.board.y; // @0x163902
  piece.state = 2; // strb #2 [piece+2] @0x1638e8
  piece.alpha = 0;
  game.order = game.order.filter((o) => o !== piece.id); // list erase @0x1638bc
  game.sounds.push(ROP5_JIGSOW_SOUNDS.SNAP); // sound 43 @0x163908
  if (game.order.length === 0) changeState(game, ROP5_JIGSOW_STATE.COMPLETE); // @0x1638d6
  return game;
}

/** Cancel button ACT3 (@0x163666): arm the cancel id, exit fade, sound 45.
 * The button ([0xa4]) is enabled by ChangeState(0) and disabled by
 * ChangeState(1) @0x1635f2, so it answers only in INTRO/PLAYING. */
export function cancelRoP5Jigsow(game) {
  if (!game || game.finished) return game;
  game.cancelPressed = false;
  game.cancelDown = false;
  if (game.state !== ROP5_JIGSOW_STATE.PLAYING) return game;
  game.drag = null;
  game.armedId = game.cancelId; // [0xf4]=[0xf0] @0x163686
  changeState(game, ROP5_JIGSOW_STATE.EXIT); // ChangeState(4) @0x16368a
  game.sounds.push(ROP5_JIGSOW_SOUNDS.CANCEL); // sound 45 @0x163690
  return game;
}

/**
 * One frame (_pnlProc__OnDraw @0x163a41 + __DrawPuzzlePiece @0x16345c):
 * placed-piece alpha first (the draw), then the state driver. The exit
 * frame sets fired (relative id, or null for the -1 sentinel @0x163b40)
 * and finished together, mirroring RunEventScript + SetDead.
 */
export function stepRoP5Jigsow(game) {
  if (!game || game.finished) return game;
  const prevState = game.state;
  beginJigsawFrame(game);
  for (const piece of game.pieces) { // __DrawPuzzlePiece alpha legs
    if (piece.state === 2) {
      piece.alpha = Math.min(piece.alpha + 10, 100); // @0x16350e
      if (piece.alpha > 99) piece.state = 3; // @0x163522
    } else if (piece.state === 3) {
      piece.alpha = Math.max(piece.alpha - 10, 0); // @0x16352c
      if (piece.alpha <= 0) piece.state = 1; // @0x163542
    }
  }
  if (game.state === ROP5_JIGSOW_STATE.INTRO) { // state 3 @0x163b14
    if (game.fade <= 0) changeState(game, ROP5_JIGSOW_STATE.PLAYING);
    else game.fade = Math.max(game.fade - 10, 0); // @0x163b24
  } else if (game.state === ROP5_JIGSOW_STATE.COMPLETE) { // state 1 @0x163a98
    if (game.glow > 99) {
      changeState(game, ROP5_JIGSOW_STATE.SETTLE); // @0x163aa2
    } else {
      game.fade = Math.min(game.fade + 5, 50); // knee 45 + 5 @0x163aa8
      game.glow = Math.min(game.glow + 10, 100); // knee 90 + 10 @0x163ac0
    }
  } else if (game.state === ROP5_JIGSOW_STATE.SETTLE) { // state 2 @0x163ace
    if (game.glow > 0) {
      game.glow = Math.max(game.glow - 10, 0); // @0x163af2
      game.fade = Math.max(game.fade - 10, 0);
    } else {
      game.waitFrames += 1; // [0xea]++ @0x163ad6
      if (game.waitFrames > 30) changeState(game, ROP5_JIGSOW_STATE.EXIT); // @0x163ae8
    }
  } else if (game.state === ROP5_JIGSOW_STATE.EXIT) { // state 4 @0x163b34
    if (game.fade > 99) {
      game.fired = game.armedId >= 0 ? game.armedId : null; // @0x163b3c
      game.finished = true; // SetDead(1) @0x163b58
    } else {
      game.fade = Math.min(game.fade + 10, 100); // knee 90 + 10 @0x163b5e
    }
  }
  finishJigsawFrame(game, prevState);
  return game;
}

/** Route one host input event into the controller (never throws). */
export function handleRoP5JigsowInput(game, input = {}) {
  if (!game) return game;
  if (input.type === 'clear') {
    game.cancelPressed = false;
    game.cancelDown = false;
    return game;
  }
  if (game.finished) return game;
  if (input.type === 'press') return pressRoP5Jigsow(game, input.x, input.y);
  if (input.type === 'move') return moveRoP5Jigsow(game, input.x, input.y);
  if (input.type === 'release') return releaseRoP5Jigsow(game);
  if (input.type === 'cancel') return cancelRoP5Jigsow(game);
  return game;
}

/** Drain the queued PlayUISoundFx ids for the host audio lane. */
export function takeRoP5JigsowSounds(game) {
  if (!game) return [];
  return game.sounds.splice(0, game.sounds.length);
}

/** Form-37 frame art (gameui `1_36.bin`, set 451 data 0): the 886x516
 *  puzzle card behind the board/tray panels. */
export const ROP5_JIGSOW_SPRITE_SET = 451;
export const ROP5_JIGSOW_FORM_PLATES = Object.freeze([
  Object.freeze({ dataIdx: 0, role: 'jigsow-frame', x: 37, y: 62 }),
]);

const JIGSOW_PLATE_DATA = new Set(ROP5_JIGSOW_FORM_PLATES.map((p) => p.dataIdx));

function jigsowPlateRole(dataIdx, rect, n) {
  const plate = ROP5_JIGSOW_FORM_PLATES.find((p) => p.dataIdx === dataIdx
    && p.x === Math.round(rect.x) && p.y === Math.round(rect.y));
  return plate?.role ?? `jigsow-plate-${dataIdx}-${n}`;
}

function collectJigsowPlateControl(control, rects, out) {
  const tail = control?.tail;
  if (control?.kind === 3 && tail && tail.spriteSetId === ROP5_JIGSOW_SPRITE_SET
    && JIGSOW_PLATE_DATA.has(tail.spriteIndex)) {
    const rect = rects?.get(control);
    if (rect) {
      out.push(roP5MinigameSprite(ROP5_JIGSOW_SPRITE_SET, tail.spriteIndex, 0,
        Math.round(rect.x), Math.round(rect.y), jigsowPlateRole(tail.spriteIndex, rect, out.length)));
    }
  }
  for (const child of control?.children ?? []) collectJigsowPlateControl(child, rects, out);
}

/** Native frame plates of form 37; empty without the mounted geometry. */
export function rop5JigsowFormPlates(game) {
  const geometry = game?.geometry;
  if (geometry?.form?.formId !== ROP5_JIGSOW_FORM || !geometry?.layout?.rects) return Object.freeze([]);
  const out = [];
  for (const top of geometry.form.children ?? []) collectJigsowPlateControl(top, geometry.layout.rects, out);
  return Object.freeze(out);
}

/**
 * Draw plan (_pnlProc__OnDraw order): the form-37 frame plate, placed
 * pieces in array order, then unplaced pieces in list order, then the
 * fore-layer fade (_pnlForeLayer__OnDraw @0x16316d, colour [0xe4] at
 * alpha [0xe8]). Piece art is the SET_28 image with the piece id as its
 * cut.
 */
export function planRoP5Jigsow(game) {
  if (!game) return { ops: [] };
  const ops = [{ kind: 'jigsow-dim', alpha: 0.5 }]; // BG layer fill @0x16314c (0x32)
  for (const plate of rop5JigsowFormPlates(game)) ops.push(plate);
  const pushPiece = (piece) => {
    const box = roP5JigsowPieceBox(game, piece);
    // __DrawPuzzlePiece @0x16345c: the base draw is ALWAYS opaque (alpha
    // byte 100 @0x1634fe); the state alpha only feeds the additive pass.
    ops.push({
      kind: 'jigsow-piece',
      id: piece.id,
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
      image: game.image,
      pieceState: piece.state,
      alpha: 1,
    });
    // Second draw @0x163560: blend flag 0x400 at glow ([0xd1]) when it is
    // positive, else the piece's own alpha — never a transparency ramp.
    const glow = game.glow > 0 ? game.glow : piece.alpha;
    if (game.glow > 0 || piece.alpha > 0) {
      ops.push({
        kind: 'jigsow-glow',
        id: piece.id,
        x: box.x,
        y: box.y,
        w: box.w,
        h: box.h,
        image: game.image,
        blend: 0x400,
        alpha: glow / 100,
      });
    }
  };
  for (const piece of game.pieces) { // array leg: placed only @0x163a54
    if (piece.state !== 0) pushPiece(piece);
  }
  for (const id of game.order) pushPiece(game.pieces[id]); // list leg @0x163a78
  if (game.geometry) {
    const cancel = jigsawCancelOp(game);
    if (cancel) ops.push(cancel);
  }
  if (game.fade > 0) {
    ops.push({ kind: 'jigsow-fade', color: game.fadeColor, alpha: game.fade / 100 });
  }
  return { ops, state: game.state, fired: game.fired, finished: game.finished };
}
