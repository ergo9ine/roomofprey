/** S09-12 — a counted dialogue starts its dwell countdown on the frame the
 *  reveal completes, not one frame later.
 *
 *  EventMgr_tickMovie @0x49d48 calls EventMgr_tickTextBox first (@0x49f34)
 *  and only then tests the just-updated +0x90/+0x98 against the total
 *  (@0x49f40-0x49f60), decrementing [em+0x80] in that same frame. The first
 *  countdown frame is therefore the reveal-completion frame.
 *
 *  The host used to tick the VM before painting the box, so the VM's
 *  dialogueRevealProbe saw the PREVIOUS paint's cursor and the countdown
 *  started one guest frame late. The probe now advances the textbox before
 *  reporting completion (boot.dialogueRevealProbe) and the following paint
 *  consumes that frame without stepping twice.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3Boot } from '../src/game/rop3/boot.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const HAVE = fs.existsSync(path.join(A3, 'manifest.json')) && fs.existsSync(path.join(A3, 'font-glyphs.json'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function bootRenderer(W = 240, H = 400) {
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

async function boot() {
  return createRoP3Boot({
    renderer: bootRenderer(),
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
}

/** Frame 0 paints the box at cursor 0; every later frame is the host's
 *  counted arm: session.tick(50) (the VM dwell test) then paintDialogue. */
async function closeFrame(session, paint, mapId, opcode, operands) {
  session.loadMap(mapId);
  session.execute({ id: 0, pc: 0 }, { opcode, operands, offset: 0 });
  const box = session.dialogue;
  const raw = box.rawText;
  paint(raw, { mode: box.mode ?? 0, opcode, frameNo: 0 });
  let frame = 0;
  while (session.dialogue === box && frame < 200) {
    frame += 1;
    session.tick(50);
    if (session.dialogue === box) paint(raw, { mode: box.mode ?? 0, opcode, frameNo: 0 });
  }
  return { frame, box };
}

test('SCR_M_00 op48[13,20] closes on frame 33 (completion frame counts)', { skip: !HAVE }, async () => {
  const b = await boot();
  const { frame, box } = await closeFrame(b.session, (text, opts) => b.paintDialogue(text, opts), 0, 48, [13, 20]);
  assert.equal(box.textId, 13);
  assert.equal(frame, 33, 'native: reveal completes on frame 14, dwell 20 drains frames 14..33');
});

test('instant op54[20,20] closes on frame 20 in scene 2', { skip: !HAVE }, async () => {
  const b = await boot();
  const { frame, box } = await closeFrame(b.session, (text, opts) => b.paintDialogue(text, opts), 2, 54, [20, 20]);
  assert.equal(box.textId, 20);
  assert.equal(frame, 20, 'native: op54 sets the page length at once, so all 20 dwell frames count');
});
