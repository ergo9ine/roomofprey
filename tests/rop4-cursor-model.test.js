/** Pack-4 cursor model pins (D2 build plan), node-only, no browser.
 *
 * Native source: `libroomofprey4.arm32`. Every claim carries its address;
 * the derivation lives in `.analysis/rop4/spec-content/cursor-model.md`
 * and the word table in
 * `tests/fixtures/rop4-cursor-model/native-words.json` is cross-checked
 * below (doc drift fails). PC+8 applied: onFunction dispatch
 * `addls pc,pc,r6,lsl#2 @0x8ae0c`, base 0x8ae14, DEFAULT @0x8ae10.
 *
 * NEVER open images. No browser. No src/ edits. Single-file run only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import {
  CURSOR_COL_ROP4,
  CHECK_PHASES_ROP4,
  TRIGGER_OK_ROP4,
  cursorRect4,
} from '../src/game/rop4/mapfile4.js';
import { tapAction4 } from '../src/game/rop4/input4.js';

const words = JSON.parse(fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'rop4-cursor-model', 'native-words.json'),
  'utf8',
));
const word = (symbol) => {
  const found = words.words.find((w) => w.symbol === symbol);
  assert.ok(found, `fixture pins ${symbol}`);
  return found;
};

/* Pure reference model of the native rules (ADDRESSES are the spec).
 * Cursor walks by 1:1 finger deltas from wherever it was; release never
 * assigns cursor := tap; confirm reads the cursor. Frame geometry and the
 * anchor are RUNTIME inputs (device-derived, never baked). */
const CLAMP_MIN = 8; // movlt r5,#8 @0x5fa0c (IMMEDIATE)
const PRESS_GUTTER = 9; // sub ip,ip,#9 @0x6045c/@0x5f82c (IMMEDIATE)
const GATE_OPEN = 100; // cmp r3,#0x64 @0x5ea64 (IMMEDIATE)

function inFullFrame(p, frame) {
  return p.x >= frame.x0 && p.x <= frame.x0 + frame.w
    && p.y >= frame.y0 && p.y <= frame.y0 + frame.h; // TouchCheckInsideGameFrame @0x5e284
}
function inPressBand(p, frame) {
  return p.x >= frame.x0 && p.x < frame.x0 + frame.w - PRESS_GUTTER
    && p.y >= frame.y0 && p.y < frame.y0 + frame.h - PRESS_GUTTER; // MoveTouchX/Y gates
}
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// One delta step through the MoveX/MoveY clamp window (touch flag path;
// X in [8,bgW-9] @0x5f8d8-0x5f9a0, Y mirror). Edge re-anchor omitted:
// the window + no-warp facts are what the build needs.
function stepAxis(cursor, delta, bg) {
  return clamp(cursor + delta, CLAMP_MIN, bg - 9);
}

function makeSession(frame, bg) {
  return {
    frame,
    bg,
    cursor: {
      // MoveCenter @0x5efb4 r1==0 arm: disp-derived centre (runtime values).
      x: frame.x0 + frame.w / 2,
      y: frame.y0 + frame.h / 2,
    },
    latched: false, // [cursor+0x25]; PressOkKey early-return @0x5f190
    anchor: { x: 0, y: 0 }, // [disp+0x16]/[disp+0x18]: live touch state
  };
}

// Press arm (Touch_Proc @0x94f90 -> MoveTouchX @0x6040c / MoveTouchY @0x5f7dc).
// The press sample re-bases the anchor (anchor := cursor + frame - touch),
// so the press-arm delta is identically 0: the press NEVER warps the cursor
// to the tap point (the no-warp fact); it only re-scans via the MoveX/MoveY
// tail (CheckMapEdge + CheckObject).
function press(session, p) {
  if (!inPressBand(p, session.frame)) return { kind: 'dropped', why: 'outside-press-band' };
  session.anchor.x = session.cursor.x + session.frame.x0 - p.x;
  session.anchor.y = session.cursor.y + session.frame.y0 - p.y;
  return { kind: 'tracked' };
}

// Drag sample: delta follows from the press point (pure 1:1 follow).
function drag(session, p) {
  if (!inPressBand(p, session.frame)) return { kind: 'dropped', why: 'outside-press-band' };
  const dx = p.x + session.anchor.x - session.frame.x0 - session.cursor.x;
  const dy = p.y + session.anchor.y - session.frame.y0 - session.cursor.y;
  session.cursor.x = stepAxis(session.cursor.x, dx, session.bg.w);
  session.cursor.y = stepAxis(session.cursor.y, dy, session.bg.h);
  return { kind: 'tracked' };
}

// Release arm (MoveTouchXY @0x6030c full-frame gates, then PressOkKey @0x5f178).
function release(session, pressPt, relPt, hitAt) {
  if (!inFullFrame(pressPt, session.frame) || !inFullFrame(relPt, session.frame)) {
    return { kind: 'dropped', why: 'outside-frame' }; // @0x94eec/@0x95020
  }
  const dx = relPt.x + session.anchor.x - session.frame.x0 - session.cursor.x;
  const dy = relPt.y + session.anchor.y - session.frame.y0 - session.cursor.y;
  session.cursor.x = stepAxis(session.cursor.x, dx, session.bg.w);
  session.cursor.y = stepAxis(session.cursor.y, dy, session.bg.h);
  if (session.latched) return { kind: 'confirm', hit: hitAt(session.cursor), latched: true };
  session.latched = true; // [cursor+0x25] := 1 @0x5f1e8
  return { kind: 'confirm', hit: hitAt(session.cursor), latched: false };
}

const DECODED = {
  sections: [{ x: 0, entries: [{ f: [100, 100, 40, 30], extra: 7 }] }],
  keyedA: [{ f: [3, 110, 110], extra: 9 }],
};
const SCENE = { id: 115, conditions: { count: 10, chunks: [{ id: 7, hex: 'ff' }, { id: 9, hex: 'ff' }] }, functions: { chunks: [] } };
const hitAt = (c) => {
  const at = tapAction4(DECODED, SCENE, c.x, c.y);
  return at.tap.kind === 'hit' ? at.tap.hit : null;
};

test('words: Touch_Proc arms, sentinels, gates (all addresses ride)', () => {
  assert.match(word('GameFrame::Touch_Proc arms').addr, /^0x94ca8$/);
  assert.equal(word('Touch_InitPressed sentinel').value, -1);
  assert.equal(word('Touch_InitReleased sentinel').value, -1);
  assert.equal(word('Touch_InitDragged sentinel').value, -1);
  assert.equal(word('MoveTouchXY release semantics').value, 1);
  assert.deepEqual(word('CheckObject phase order').value, [4, 1, 3]);
  // Slop rect immediates cross-checked against the committed port geometry.
  assert.equal(word('GetCursorColX').value, 'cursorX - 8 (sub #8 @0x5e64c)');
  assert.deepEqual({ ...CURSOR_COL_ROP4 }, { dx: -8, dy: -12, w: 18, h: 22 });
  assert.deepEqual(cursorRect4(110, 110), { x: 102, y: 98, w: 18, h: 22 });
  assert.deepEqual(CHECK_PHASES_ROP4.map((p) => p.kind), [4, 1, 3]);
  assert.equal(TRIGGER_OK_ROP4, 2);
});

test('tap-vs-drag distinction: clean far tap confirms at the stale cursor (miss), drag confirms at the walked endpoint', () => {
  const frame = { x0: 0, y0: 0, w: 400, h: 240 };
  const bg = { w: 400, h: 240 };
  // Cursor rests far from the hotspot (scene-entry centre area).
  const s = makeSession(frame, bg);
  s.cursor = { x: 30, y: 30 };
  s.latched = false;
  // Clean tap ON the hotspot (110,110): press re-bases the anchor, the
  // press-arm delta is identically 0 (no warp), and the release carries
  // zero delta — the cursor never leaves (30,30).
  press(s, { x: 110, y: 110 });
  assert.deepEqual(s.cursor, { x: 30, y: 30 }, 'press never warps (MoveTouchX @0x6040c delta identically 0)');
  const tap = release(s, { x: 110, y: 110 }, { x: 110, y: 110 }, hitAt);
  assert.equal(tap.kind, 'confirm');
  assert.deepEqual(s.cursor, { x: 30, y: 30 }, 'zero-delta release moves nothing (MoveTouchXY @0x6030c never assigns cursor := tap)');
  assert.equal(tap.hit, null, 'far tap misses natively at the stale cursor — the port answers the finger (D2)');
  // Tap already sitting on the cursor: native and port agree (the only case).
  const sOn = makeSession(frame, bg);
  sOn.cursor = { x: 110, y: 110 };
  press(sOn, { x: 110, y: 110 });
  const onTap = release(sOn, { x: 110, y: 110 }, { x: 110, y: 110 }, hitAt);
  assert.equal(onTap.hit?.kind, 'colAni', 'cursor-on-tap confirms (D1 order: colAni beats zone)');
  // Drag: press@30 re-bases, samples walk the cursor 1:1 to the endpoint.
  const s3 = makeSession(frame, bg);
  s3.cursor = { x: 30, y: 30 };
  press(s3, { x: 30, y: 30 });
  drag(s3, { x: 70, y: 70 });
  const dragRes = release(s3, { x: 30, y: 30 }, { x: 110, y: 110 }, hitAt);
  assert.deepEqual(s3.cursor, { x: 110, y: 110 }, 'cursor = pre-tap pos + summed finger deltas');
  assert.equal(dragRes.hit?.kind, 'colAni', 'walked endpoint confirms, not the release point by warp');
  // Clamped walk: bg smaller than the frame — the cursor stops at bg-9
  // while the finger keeps going, so confirm lands short of the finger.
  const s4 = makeSession(frame, { w: 200, h: 200 });
  s4.cursor = { x: 30, y: 30 };
  press(s4, { x: 30, y: 30 });
  const clip = release(s4, { x: 30, y: 30 }, { x: 390, y: 200 }, hitAt);
  assert.deepEqual(s4.cursor, { x: 191, y: 191 }, 'walk clamps at [8,bg-9] (MoveX @0x5f8d8-0x5f9a0)');
  assert.equal(clip.kind, 'confirm');
});

test('gates: press-band gutter, full-frame release, out-of-frame drop, latch', () => {
  const frame = { x0: 0, y0: 0, w: 400, h: 240 };
  const bg = { w: 400, h: 240 };
  const s = makeSession(frame, bg);
  // 9px gutter: press band shaved (MoveTouchX/Y @0x6045c/@0x5f82c), release full.
  assert.equal(press(s, { x: 395, y: 100 }).kind, 'dropped');
  assert.equal(inFullFrame({ x: 395, y: 100 }, frame), true);
  // Out-of-frame press or release drops the whole tap (@0x94eec/@0x95020).
  assert.equal(release(s, { x: 500, y: 100 }, { x: 110, y: 110 }, hitAt).why, 'outside-frame');
  assert.equal(release(s, { x: 110, y: 110 }, { x: 110, y: 300 }, hitAt).why, 'outside-frame');
  // Clamp window [8,bg-9] (MoveX @0x5f8d8-0x5f9a0): the walk cannot leave it.
  assert.equal(stepAxis(30, 1000, 400), 391);
  assert.equal(stepAxis(30, -1000, 400), 8);
  // Latch: second PressOkKey without consume is a no-op (@0x5f190).
  const s2 = makeSession(frame, bg);
  s2.cursor = { x: 110, y: 110 };
  const first = release(s2, { x: 110, y: 110 }, { x: 110, y: 110 }, hitAt);
  assert.equal(first.latched, false);
  const second = release(s2, { x: 110, y: 110 }, { x: 110, y: 110 }, hitAt);
  assert.equal(second.latched, true, 'port has no +0x25 latch and would double-fire');
});

test('init/resets/draw/PC+8 words ride with addresses', () => {
  const init = word('Cursor::InitValue');
  assert.equal(init.addr, '0x5f02c');
  assert.ok(init.immediates.some((i) => i.addr === '0x5f0a4' && i.value === 100 && i.class === 'IMMEDIATE'));
  const center = word('MoveCenter initial cursor');
  assert.equal(center.addr, '0x5efb4');
  assert.ok(center.resets.some((r) => r.includes('@0x9696c')), 'scene/resource load recenters');
  assert.ok(center.value.includes('op25/46/61'), 'non-reset arms named');
  const draw = word('DrawCursor');
  assert.equal(draw.addr, '0x5e7d8');
  assert.ok(draw.cells.some((c) => /no image-id immediate/.test(c)));
  assert.match(draw.value, /Map::DrawMap @0xaa70c/);
  assert.match(word('onFunction PC+8 dispatch').value, /base 0x8ae14/);
  assert.equal(GATE_OPEN, 100);
});

test('phone-case blindness: hit-only, cursor-free taps', () => {
  const src = fs.readFileSync(
    path.join(path.dirname(fileURLToPath(import.meta.url)), 'headless', 'rop4-mobile.mjs'), 'utf8');
  const tap = src.slice(src.indexOf("id: 'rop4-mobile-canvas-tap'"));
  const body = tap.slice(0, tap.indexOf('return {'));
  assert.match(body, /80,137:hit/, 'case asserts a hit at the tapped point');
  // [p4-H7] superseded: post-H3 the world lane WALKS the stepped cursor to
  // the target cell (`MoveTouchXY @0x6030c` release step + `PressOkKey
  // @0x5f178` confirms AT THE CURSOR CELL), so a mobile case that reads or
  // lands the cursor is on-model, not blind-breaking. The hit-at-the-tapped-
  // point assertion above is the load-bearing blindness proof that remains.
  const first = fs.readFileSync(
    path.join(path.dirname(fileURLToPath(import.meta.url)), 'headless', 'cases.mjs'), 'utf8');
  assert.match(first, /id: 'mobile-touch-first-room'/);
  assert.match(first, /mapId: 0/, 'pack-1 map-0 case: wrong pack for a pack-4 cursor, blind by construction');
});
