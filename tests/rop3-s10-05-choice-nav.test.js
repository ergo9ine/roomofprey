/**
 * S10-05 — Choice navigation repaints must not advance the question or check-sprite animation outside the game frame clock.
 *
 * Native:
 * - EventMgr_KeyPressed @0x4964c: UP/DOWN arm 0x496dc-0x49724 calls changeCMCursorEff(0,8)
 *   @0x496e4 and moves cursor via MenuFrame_keyUpDown @0x77970; it never calls tickTextBox
 *   @0x48384 or setCurLineLength @0x4823c.
 * - EventMgr_tickMovie @0x49d48: Choice arm @0x4a0a8-0x4a0b8 calls tickTextBox once during
 *   the scheduled EventMgr_Render frame.
 * - MenuFrame_drawCMEff @0x78a98: Steps the check-sprite cell during EventMgr_Render frames,
 *   never on input events.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { createRoP3SelectAdapter } from '../src/ui/rop3/select.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const HAVE = fs.existsSync(path.join(A3, 'manifest.json')) && fs.existsSync(path.join(A3, 'font-glyphs.json'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function createSinkRenderer(W = 240, H = 400) {
  const ctx = {
    canvas: { width: W, height: H },
    globalAlpha: 1, fillStyle: '#000000', strokeStyle: '', lineWidth: 1,
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, rect() {}, roundRect() {}, fill() {}, strokeRect() {},
    drawImage() {}, fillRect() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  return { ctx, async loadImage() { return { width: 10, height: 10, px: new Uint8ClampedArray(400) }; } };
}

test('S10-05: choice navigation repaints keep prompt cursor and check-sprite cell unchanged', { skip: !HAVE }, async () => {
  const renderer = createSinkRenderer();
  const boot = await createRoP3Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  const s = boot.session;

  // Set up an op90 timed choice with a question prompt
  s.loadMap(131);
  s.execute({ id: 0, pc: 0 }, { opcode: 90, operands: [10, 1, 10, 11, 12, 1], offset: 0 });
  assert.equal(s.wait, 'select', 'session is waiting on choice');

  // Pre-load check-sprite art
  boot.selectCmEff(8);
  boot.drawSelectCMEff(renderer.ctx, { x: 10, y: 10 });
  await new Promise((resolve) => setTimeout(resolve, 50));

  let lastDrawnCm = null;
  const selectAdapter = createRoP3SelectAdapter({
    session: {
      selectState: () => s.select,
      selectShift: (d) => s.moveSelectCursor(d),
      selectConfirm: (r, id) => s.beginSelectConfirm(r, id),
      selectBack: () => true,
    },
    ctx: renderer.ctx,
    publish: () => {},
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: () => 140,
    selectContentH: () => 100,
    selectCmEff: (action) => boot.selectCmEff(action),
    paintAssets: () => ({
      cmEff: (ctx, op) => {
        lastDrawnCm = boot.drawSelectCMEff?.(ctx, op);
        return lastDrawnCm;
      },
    }),
  });
  selectAdapter.mount();

  // Frame 1: First render of prompt (untyped, cursor 0)
  s._hostFrameSeq = 1;
  boot.paintDialogue(s.dialogue?.rawText ?? '', { animate: true, advance: true, advanceToken: 1 });
  // Frame 2: Step prompt typing once
  s._hostFrameSeq = 2;
  boot.paintDialogue(s.dialogue?.rawText ?? '', { animate: true, advance: true, advanceToken: 2 });
  const cursorAfterFrame2 = boot.dialogueRevealState().cursor;
  assert.ok(cursorAfterFrame2 > 0, 'prompt cursor stepped on scheduled frame 2');

  // Input navigation key 1 (DOWN moves none -> row 0):
  selectAdapter.handleKey('down');
  // Input-only repaint 1 (advanceMs = 0):
  boot.paintDialogue(s.dialogue?.rawText ?? '', { animate: false });
  selectAdapter.paint(0);

  assert.equal(
    boot.dialogueRevealState().cursor,
    cursorAfterFrame2,
    'DOWN navigation key repaint must not advance question cursor',
  );
  assert.equal(lastDrawnCm?.cell, 0, 'first input repaint draws cell 0');

  // Input-only repaint 2 before scheduled timer frame:
  boot.paintDialogue(s.dialogue?.rawText ?? '', { animate: false });
  selectAdapter.paint(0);

  assert.equal(
    boot.dialogueRevealState().cursor,
    cursorAfterFrame2,
    'second input repaint must keep question cursor unchanged',
  );
  assert.equal(
    lastDrawnCm?.cell,
    0,
    'check-sprite cell must remain 0 across multiple input repaints before scheduled frame',
  );

  // Scheduled timer frame arrives (advanceMs = 50, advanceToken = 3):
  s._hostFrameSeq = 3;
  boot.paintDialogue(s.dialogue?.rawText ?? '', { animate: true, advance: true, advanceToken: 3 });
  selectAdapter.paint(50);

  assert.ok(
    boot.dialogueRevealState().cursor > cursorAfterFrame2,
    'scheduled frame 3 advances question cursor',
  );
  assert.equal(
    lastDrawnCm?.cell,
    0,
    'scheduled frame 3 draws cell 0 then advances to cell 1',
  );

  // Confirm choice on scheduled frame (starts close animation, closePhase > 0):
  selectAdapter.handleKey('OK');
  s._hostFrameSeq = 4;
  selectAdapter.paint(50);
  assert.equal(
    lastDrawnCm?.cell,
    1,
    'scheduled close frame 4 draws cell 1',
  );

  // Key pressed during close phase / between scheduled frames:
  // Native MenuFrame_drawCMEff @0x78a98 draws the current cell (0x78b04) and increments
  // for the NEXT frame (0x78b28). EventMgr_KeyPressed @0x496d0-0x496d8 ignores keys during
  // close phase with no draw. A non-advancing host repaint must replay the last drawn cell 1.
  const ignored = selectAdapter.handleKey('up');
  assert.equal(ignored, 'answered', 'key during close phase is ignored');
  selectAdapter.paint(0);
  assert.equal(
    lastDrawnCm?.cell,
    1,
    'non-advancing repaint after scheduled close frame must replay last drawn cell 1 (not pre-draw cell 2)',
  );

  // Repeated non-advancing repaint:
  selectAdapter.paint(0);
  assert.equal(
    lastDrawnCm?.cell,
    1,
    'repeated non-advancing repaint must continue to replay cell 1',
  );
});
