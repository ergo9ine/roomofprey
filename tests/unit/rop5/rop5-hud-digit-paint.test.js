// @ts-check
/**
 * Room of Prey 5 — HUD `SET_32:1` unread badge digit paint regression.
 *
 * Form 1 badge numerals must blit native 11x16 glyphs at a 9px advance,
 * centred inside the active panel (1-digit reg 55, 2-digit reg 54,
 * 3-digit reg 56), matching the audited convention already used by the
 * collection, extra, and routemap forms. The destination size stays
 * 11x16 even when the active panel rect is taller than 16px.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { drawCflUiForm } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { centeredDigitX } from '../../../src/packs/rop5/ui/cfl-ui/bitmap-numbers.js';
import { createCflUiHudForm } from '../../../src/packs/rop5/ui/cfl-ui/ingame/hud-form.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const SURFACE = Object.freeze({ width: 960, height: 640 });
const STRIP = Object.freeze({ tag: '32:1' });
const BADGE_REGS = Object.freeze({ d1: 55, d2: 54, d3: 56 });
const STRIP_W = 80;
const STRIP_H = 120;
const SRC_W = STRIP_W / 10;
const DEST_W = 11;
const DEST_H = 16;
const ADVANCE = 9;

/** Minimal recording ctx sufficient for a full Form 1 draw. */
function recordingCtx() {
  const draws = [];
  const noop = () => {};
  const ctx = {
    canvas: { width: 960, height: 640 },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    globalAlpha: 1,
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    setTransform: noop,
    resetTransform: noop,
    beginPath: noop,
    rect: noop,
    clip: noop,
    fillRect: noop,
    strokeRect: noop,
    clearRect: noop,
    fillText: noop,
    strokeText: noop,
    arc: noop,
    ellipse: noop,
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    measureText: (text) => ({ width: Array.from(String(text)).length * 9 }),
    drawImage: (...args) => draws.push(args),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1 }),
  };
  return { ctx, draws };
}

/** Assets with a marked 10-cell `32:1` digit strip (80x120, so srcW 8). */
function makeAssets() {
  return {
    spriteSet: () => null,
    spriteImage: (setNo, idx) => ({ setNo, idx, w: 8, h: 8 }),
    imageAt(setNo, imgNo) {
      if (setNo === 32 && imgNo === 1) return { drawable: STRIP, w: STRIP_W, h: STRIP_H };
      return { drawable: { setNo, idx: imgNo }, w: 8, h: 8 };
    },
  };
}

const ASSETS = makeAssets();
const digitBlits = (draws) => draws.filter((args) => args[0] === STRIP);
const badgeOps = (trace) => trace.filter((op) => op.role === 'unreadBadge');

/** @param {any} adapter @param {number} reg @returns {{ x: number, y: number, w: number, h: number }} */
function panelRectOf(adapter, reg) {
  const r = adapter.form.controlByReg(reg).rect;
  return { x: r.x, y: r.y, w: r.w, h: r.h };
}

/** Paint the full Form 1 HUD with the given unread count. */
function paintHud(unreadCount, beforeDraw) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(
    ROOT, 'public', 'assets5', 'blobs', 'gameui.png', '1_0.bin',
  )));
  const parsed = parseRoP5Form(bytes, { formIndex: 0 });
  const adapter = createCflUiHudForm(parsed, { surface: SURFACE, unreadCount });
  if (typeof beforeDraw === 'function') beforeDraw(adapter);
  const { ctx, draws } = recordingCtx();
  /** @type {any[]} */
  const trace = [];
  drawCflUiForm(ctx, adapter.form, ASSETS, { traceSink: (op) => trace.push(op) });
  return { adapter, draws, trace };
}

/** Expected nine-arg digit blits for `value` centred in `panelRect`. */
function expectedBlits(panelRect, value) {
  const digits = String(value);
  const startX = centeredDigitX(panelRect.x, panelRect.w, digits.length, ADVANCE);
  return Array.from(digits).map((ch, i) => {
    const digit = ch.charCodeAt(0) - 48;
    return [STRIP, digit * SRC_W, 0, SRC_W, STRIP_H, startX + i * ADVANCE, panelRect.y, DEST_W, DEST_H];
  });
}

/** Assert badge blits + trace for `unreadCount` on panel `reg`. */
function assertBadgePaint(unreadCount, reg) {
  const { adapter, draws, trace } = paintHud(unreadCount);
  const rect = panelRectOf(adapter, reg);
  const blits = digitBlits(draws);
  assert.equal(blits.length, String(unreadCount).length, `unread ${unreadCount} blit count`);
  assert.deepEqual(blits, expectedBlits(rect, unreadCount), `unread ${unreadCount} 11x16 at 9px advance on reg ${reg}`);
  for (const blit of blits) assert.equal(blit.length, 9, 'nine-arg drawImage');
  const ops = badgeOps(trace);
  assert.equal(ops.length, 1, `unread ${unreadCount} trace op count`);
  assert.equal(ops[0].role, 'unreadBadge');
  assert.equal(ops[0].value, unreadCount);
  assert.equal(ops[0].setNo, 32);
  assert.equal(ops[0].baseImg, 1);
}

test('hud-digit-paint: unread 0 paints no digits and emits no badge op', () => {
  const { draws, trace } = paintHud(0);
  assert.equal(digitBlits(draws).length, 0, 'no digit blits at unread 0');
  assert.equal(badgeOps(trace).length, 0, 'no unreadBadge ops at unread 0');
});

test('hud-digit-paint: unread 7 draws one 11x16 digit on the d1 reg 55 panel', () => {
  assertBadgePaint(7, BADGE_REGS.d1);
});

test('hud-digit-paint: unread 48 draws two 11x16 digits on the d2 reg 54 panel', () => {
  assertBadgePaint(48, BADGE_REGS.d2);
});

test('hud-digit-paint: unread 105 draws three 11x16 digits on the d3 reg 56 panel', () => {
  assertBadgePaint(105, BADGE_REGS.d3);
});

test('hud-digit-paint: tall panel rect keeps 11x16 destination size (no vertical stretch)', () => {
  const { adapter, draws, trace } = paintHud(48, (hud) => {
    hud.form.controlByReg(BADGE_REGS.d2).rect.h = 40;
  });
  const rect = panelRectOf(adapter, BADGE_REGS.d2);
  assert.equal(rect.h, 40, 'panel rect stretched before draw');
  const blits = digitBlits(draws);
  assert.deepEqual(blits, expectedBlits(rect, 48), 'dest size stays 11x16 on a tall panel');
  for (const blit of blits) {
    assert.equal(blit[7], DEST_W, 'destW stays 11');
    assert.equal(blit[8], DEST_H, 'destH stays 16');
    assert.equal(blit[6], rect.y, 'destY stays at panel top');
  }
  const ops = badgeOps(trace);
  assert.equal(ops.length, 1, 'one unreadBadge op for the tall panel case');
  assert.equal(ops[0].value, 48);
});
