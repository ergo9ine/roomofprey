/** Pack-4 cursor model BUILD proofs (D2), node-only, no browser.
 *
 * Proves the built model against the D1 fixture (spec:
 * `.analysis/rop4/spec-content/cursor-model.md`, words:
 * `tests/fixtures/rop4-cursor-model/native-words.json`, reference model:
 * `tests/rop4-cursor-model.test.js`):
 *   (a) cursor at the disp centre, a clean tap at (110,110) far away -> MISS
 *   (b) drag from the centre to (110,110) then tap -> D1 colAni (evtIdx 9, condId 9)
 *   (c) the [8, bg-9] clamps on the walk (floor and ceiling)
 *   (d) op14 resets the cursor, op25 does not (camera recenters, transitions do not)
 *   (e) the paint plan at two display sizes places the sprite at the cursor
 *       cell and the canvas stays blank 0 (art unstaged -> fail closed by name)
 *
 * NEVER open images. No browser. Single-file run only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CURSOR_COL_ROP4,
  cursorRect4,
} from '../src/game/rop4/mapfile4.js';
import {
  makeCursor4,
  pressCursor4,
  dragCursor4,
  releaseCursor4,
  pressOkKey4,
  doingOkKey4,
  unlatchCursor4,
  cursorTapAction4,
  resetCursorForOp4,
  resetCursorForCamera4,
  resetCursorForSceneLoad4,
  cursorCenter4,
  cursorCell4,
  inPressBand4,
  CURSOR4_IMMEDIATES,
  tapPlacement,
} from '../src/game/rop4/events4.js';
import {
  ROP4_CURSOR_COL,
  ROP4_CURSOR_PAINT_FORMAT,
  ROP4_UNKNOWN_CURSOR_ART,
  cursorArtRecordName4,
  buildRoP4CursorPaint4,
} from '../src/render/rop4/cursor.js';

/* D1 fixture (worldtap-boot-faithful): zone 100,100 40x30 E7 + colAni
 * anchor (110,110) E9; the bank carries both conds so the winner
 * discriminates. Frame/bg 400x240 are RUNTIME inputs (live disp halves /
 * map data), not baked natives. */
const DECODED = {
  sections: [{ x: 0, entries: [{ f: [100, 100, 40, 30], extra: 7 }] }],
  keyedA: [{ f: [3, 110, 110], extra: 9 }],
};
const SCENE = {
  id: 115,
  conditions: { count: 10, chunks: [{ id: 7, hex: 'ff' }, { id: 9, hex: 'ff' }] },
  functions: { chunks: [] },
};
const FRAME = { x0: 0, y0: 0, w: 400, h: 240 };
const BG = { w: 400, h: 240 };

function centreSession() {
  return makeCursor4({ frame: FRAME, bg: BG });
}

test('init: cursor at the disp centre from LIVE halves (MoveCenter @0x5efb4); no device number baked', () => {
  const s = centreSession();
  assert.deepEqual(s.cursor, { x: 200, y: 120 }, 'X = disp-origin + anchor + (disp-w >> 1)');
  assert.deepEqual(cursorCenter4(s), { x: 200, y: 120 });
  const odd = makeCursor4({ frame: { x0: 10, y0: 4, w: 321, h: 201 }, bg: BG });
  assert.deepEqual(odd.cursor, { x: 10 + (321 >> 1), y: 4 + (201 >> 1) }, '>>1 halving, live origin');
  assert.equal(odd.scanGate, 100, 'InitValue gate open @0x5f0a4');
  assert.equal(odd.latched, false, '[+0x25]=0');
  assert.equal(odd.evtState, -1, '[+0x20]=-1');
  assert.deepEqual(odd.box, { step: 5, band: 9, insetX: 0x28, insetY: 0x14, right: 321 - 0x28, bottom: 201 - 0x14 },
    'InitValue 9/5/0x28/0x14 + frameW-0x28/frameH-0x14 re-derived from the LIVE size');
  assert.throws(() => makeCursor4({ frame: { x0: 0, y0: 0, w: 400.5, h: 240 }, bg: BG }), /device-derived/,
    'a non-integer frame is refused (never a baked/scaled guess)');
  assert.throws(() => makeCursor4({ frame: FRAME }), /CONSTANT-RAM/, 'bg is map data the caller reads');
});

test('(a) clean far tap: press re-bases (no warp @0x6040c), zero-delta release (MoveTouchXY @0x6030c), confirm at the stale cursor -> MISS', () => {
  const s = centreSession();
  const before = { ...s.cursor };
  assert.deepEqual(pressCursor4(s, { x: 110, y: 110 }), { kind: 'tracked' });
  assert.deepEqual(s.cursor, before, 'the press NEVER warps the cursor to the finger');
  assert.deepEqual(s.anchor, { x: 90, y: 10 }, 'anchor := cursor + frameOrigin - press (press delta is identically 0)');
  const res = cursorTapAction4(s, DECODED, SCENE, { x: 110, y: 110 });
  assert.equal(res.kind, 'confirm');
  assert.deepEqual(res.cursor, before, 'the release applied zero delta — the cursor stayed at the centre');
  assert.equal(res.tap.kind, 'miss', 'PressOkKey reads the CURSOR cells: the far finger hits nothing');
  assert.equal(res.resolution, null);
  // Latch @0x5f190: a second confirm early-returns (the port would double-fire).
  pressCursor4(s, { x: 110, y: 110 });
  const again = cursorTapAction4(s, DECODED, SCENE, { x: 110, y: 110 });
  assert.equal(again.repeat, true, 'the +0x25 latch was set: no re-scan, no park, no dispatch');
  assert.equal(again.tap, null);
  unlatchCursor4(s);
  // The only tap-point that confirms: the one already sitting on the cursor.
  const on = centreSession();
  pressCursor4(on, { x: 200, y: 120 });
  dragCursor4(on, { x: 110, y: 110 });
  dragCursor4(on, { x: 200, y: 120 });
  unlatchCursor4(on);
  const back = cursorTapAction4(on, DECODED, SCENE, { x: 200, y: 120 });
  assert.deepEqual(back.cursor, { x: 200, y: 120 }, 'dragged back: confirm at the walked endpoint, not the finger-warp');
  assert.equal(back.tap.kind, 'miss');
});

test('(b) drag-to-tap: centre -> (110,110) -> tap confirms the D1 colAni hit (evtIdx 9 -> condId 9) as before', () => {
  const s = centreSession();
  assert.deepEqual(pressCursor4(s, { x: 200, y: 120 }), { kind: 'tracked' }, 'press AT the cursor rest: anchor stays 0');
  const walked = dragCursor4(s, { x: 110, y: 110 });
  assert.equal(walked.kind, 'tracked');
  assert.deepEqual(walked.delta, { x: -90, y: -10 }, '1:1 summed finger delta, no scale, no dead zone');
  assert.deepEqual(s.cursor, { x: 110, y: 110 });
  const res = cursorTapAction4(s, DECODED, SCENE, { x: 110, y: 110 });
  assert.equal(res.tap.kind, 'hit');
  assert.equal(res.tap.hit.kind, 'colAni', 'D1 order intact at the cursor cell: doors -> colAni -> zones');
  assert.equal(res.tap.hit.evtIdx, 9);
  assert.deepEqual(res.resolution, { status: 'chunk', condId: 9 });
  assert.deepEqual(s.parked, { style: 0, x: 110, y: 110 }, 'hit parks +0x106/+0x108 (style bit from +0x26)');
  assert.equal(s.evtState, 9, '[+0x20] latched evt state for DoingOkKey');
  assert.equal(s.latched, true);
  // DoingOkKey @0x5f38c: edge-first — a held edge unlatches and fires NOTHING.
  s.edgeHeld = true;
  const edge = doingOkKey4(s, {});
  assert.equal(edge.kind, 'edge');
  assert.equal(edge.dispatched, false);
  assert.equal(s.latched, false, '@0x5f358 unlatch, no event');
  // Without the edge it dispatches trigger 2 (mov r1,#2 @0x8a42c).
  s.edgeHeld = false;
  pressCursor4(s, { x: 110, y: 110 });
  const confirm = pressOkKey4(s, tapPlacement(DECODED, s.cursor.x, s.cursor.y), 9);
  assert.equal(confirm.kind, 'confirm');
  const seen = [];
  assert.deepEqual({ ...doingOkKey4(s, { dispatch: (t, e) => seen.push(`${t}:${e}`) }) }, {
    kind: 'dispatched', dispatched: true, evtIdx: 9, trigger: 2,
  });
  assert.deepEqual(seen, ['2:9'], 'trigger 2 into OnEventMsgOkKey @0x8a428');
});

test('(c) clamps: the walk stops at 8 and bg-9 while the finger keeps going (MoveX @0x5fa0c/@0x5f8e0 family)', () => {
  const s = centreSession();
  s.cursor = { x: 30, y: 30 };
  pressCursor4(s, { x: 30, y: 30 });
  assert.deepEqual(dragCursor4(s, { x: 390, y: 230 }).delta, { x: 360, y: 200 });
  assert.deepEqual(s.cursor, { x: 390, y: 230 }, 'a finger inside the -9 gutter walks free (band < w-9)');
  cursorTapAction4(s, DECODED, SCENE, { x: 399, y: 239 });
  assert.deepEqual(s.cursor, { x: 391, y: 231 }, 'release clamps at bg-9: 390+9 -> 399 -> 391, 230+9 -> 239 -> 231');
  const f = centreSession();
  f.cursor = { x: 30, y: 30 };
  pressCursor4(f, { x: 30, y: 30 });
  dragCursor4(f, { x: 5, y: 5 });
  assert.deepEqual(f.cursor, { x: 8, y: 8 }, 'floor 8 on both axes (movlt r5,#8 @0x5fa0c)');
  // Small bg inside the frame: the confirm lands SHORT of the finger.
  const t = makeCursor4({ frame: FRAME, bg: { w: 200, h: 200 } });
  t.cursor = { x: 30, y: 30 };
  pressCursor4(t, { x: 30, y: 30 });
  const res = cursorTapAction4(t, DECODED, SCENE, { x: 199, y: 199 });
  assert.deepEqual(t.cursor, { x: 191, y: 191 }, 'clamped walk: bg-9 = 191, the release delta was absorbed by the clamp');
  assert.equal(res.cursor.x, 191);
  // Gutter band: the -9 shave only lives on press/drag (the release band is FULL).
  assert.equal(pressCursor4(centreSession(), { x: 395, y: 100 }).kind, 'dropped');
  assert.equal(inPressBand4({ x: 395, y: 100 }, FRAME), false);
  const g = centreSession();
  pressCursor4(g, { x: 200, y: 120 });
  assert.equal(dragCursor4(g, { x: 395, y: 100 }).kind, 'dropped', 'drag past the gutter returns 0 (@0x6045c/@0x5f82c)');
  assert.deepEqual(g.cursor, { x: 200, y: 120 }, 'the dropped sample moved nothing');
});

test('gates/drops: out-of-frame release drops, no gesture drops, sentinel cells (-1 @0x97d18/@0x97d40/@0x97d68)', () => {
  const s = centreSession();
  assert.equal(pressCursor4(s, { x: 500, y: 100 }).kind, 'dropped');
  assert.equal(s.touch.pressX, -1, 'a dropped press arms nothing — the cells keep the sentinel');
  s.touch.pressX = 500; // stale RAM press from before a live frame change (@0x94eec re-tests it)
  s.touch.pressY = 100;
  assert.equal(releaseCursor4(s, { x: 110, y: 110 }).why, 'outside-frame', '@0x94eec: press point fails the frame test');
  pressCursor4(s, { x: 100, y: 100 });
  assert.equal(releaseCursor4(s, { x: 110, y: 300 }).why, 'outside-frame', '@0x95020: release point outside');
  const bare = centreSession();
  assert.equal(bare.touch.pressX, -1, 'empty touch cells are -1 sentinels');
  assert.equal(releaseCursor4(bare, { x: 110, y: 110 }).why, 'no-press-gesture');
  const done = centreSession();
  pressCursor4(done, { x: 100, y: 100 });
  releaseCursor4(done, { x: 100, y: 100 });
  assert.equal(done.touch.pressX, -1, 'the committed gesture clears its cells');
  assert.equal(done.touch.releaseX, 100, 'release cells +0x44/+0x48 hold the commit');
});

test('(d) resets: op14 (@0x8b524) and the camera procs recenter; op25/46/61 transitions do NOT', () => {
  const s = centreSession();
  pressCursor4(s, { x: 200, y: 120 });
  dragCursor4(s, { x: 110, y: 110 });
  assert.deepEqual(s.cursor, { x: 110, y: 110 });
  assert.equal(resetCursorForOp4(s, 14), true);
  assert.deepEqual(s.cursor, { x: 200, y: 120 }, 'MoveCenter tail of the op14 arm');

  const t = centreSession();
  pressCursor4(t, { x: 200, y: 120 });
  dragCursor4(t, { x: 110, y: 110 });
  for (const op of [25, 46, 61]) {
    assert.equal(resetCursorForOp4(t, op), false, `op${op} arm (@0x8b214/@0x8b0e0/@0x8b04c) does not touch the cursor`);
  }
  assert.deepEqual(t.cursor, { x: 110, y: 110 }, 'the cursor persists across transitions');
  assert.equal(resetCursorForCamera4(t, 'ProcMovingCamera'), true, 'Camera::ProcMovingCamera recenters');
  assert.equal(resetCursorForCamera4(centreSession(), 'SomeOtherProc'), false);
  const u = centreSession();
  u.cursor = { x: 42, y: 43 };
  resetCursorForSceneLoad4(u);
  assert.deepEqual(u.cursor, { x: 200, y: 120 }, 'ChangeLoadRes @0x9696c / LoadGameRes @0x96c08 recenters');
  assert.equal(u.latched, false, 'InitValue clears the +0x25 latch');
  assert.equal(u.evtState, -1);
});

test('(e) paint plan: two display sizes place the sprite cell at the cursor; unstaged art fails closed — blank canvas 0', () => {
  assert.deepEqual({ ...ROP4_CURSOR_COL }, { ...CURSOR_COL_ROP4 }, 'paint cell == the pinned hit slop');
  const name = cursorArtRecordName4({ s14: 2, s15: 0, s16: 1 });
  assert.equal(name, 'rop4-cursor-mot2-sub0-frame1', 'art is keyed BY NAME from the state cells');

  const big = centreSession();
  const p1 = buildRoP4CursorPaint4({ cursor: big.cursor, displayW: 400, displayH: 240 });
  assert.equal(p1.format, ROP4_CURSOR_PAINT_FORMAT);
  assert.deepEqual(p1.rect, cursorRect4(200, 120), 'sprite slot at the cursor cell: 200-8, 120-12, 18x22');
  assert.deepEqual(p1.rect, cursorCell4(big));
  assert.equal(p1.art.status, 'unstaged');
  assert.equal(p1.art.failClosed, ROP4_UNKNOWN_CURSOR_ART, 'fails closed BY NAME while no record is staged');
  assert.deepEqual([...p1.pixelCalls], [], 'no pixels invented — never a baked image id');
  assert.equal(p1.canvasBlank, true, 'the canvas stays blank 0 (0x0000 is opaque black)');

  const smallFrame = { x0: 0, y0: 0, w: 320, h: 200 };
  const small = makeCursor4({ frame: smallFrame, bg: smallFrame });
  const p2 = buildRoP4CursorPaint4({ cursor: small.cursor, displayW: 320, displayH: 200 });
  assert.deepEqual(p2.cursor, { x: 160, y: 100 }, 'initial centre follows the LIVE disp size (device-derived)');
  assert.deepEqual(p2.rect, cursorRect4(160, 100), 'the slot tracks the cursor, not a baked position');
  assert.equal(p2.canvasBlank, true);
  assert.throws(() => buildRoP4CursorPaint4({ cursor: big.cursor }), /live view size/,
    'no live size, no plan (read the display halves, never bake)');

  // Gate +0x24 == 0: DrawCursor skips @0x5e7f4 — nothing painted, even staged.
  const staged = { [name]: { width: 18, height: 22 } };
  const gated = buildRoP4CursorPaint4({ cursor: big.cursor, displayW: 400, displayH: 240, drawGate: 0, art: { s14: 2 }, stagedArt: staged });
  assert.equal(gated.gate.open, false);
  assert.deepEqual([...gated.pixelCalls], []);
  // Staged record: exactly one sprite call AT the cursor cell (the gap closes
  // when the art job stages `rop4-cursor-mot2-sub0-frame1`, nothing invented).
  const drawn = buildRoP4CursorPaint4({ cursor: big.cursor, displayW: 400, displayH: 240, art: { s14: 2, s16: 1 }, stagedArt: { [name]: staged[name] } });
  assert.equal(drawn.art.status, 'staged');
  assert.equal(drawn.pixelCalls.length, 1);
  assert.deepEqual(drawn.pixelCalls[0].rect, cursorRect4(200, 120));
  assert.equal(CURSOR4_IMMEDIATES.gutter, 9);
});
