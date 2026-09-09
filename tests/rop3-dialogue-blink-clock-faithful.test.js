/** S09-13 — the next-page marker blinks on the native MainFrame counter,
 *  which EventMgr_initTextBox resets.
 *
 *  EventMgr_drawDnArrow @0x42204 reads the shared counter modulo 10
 *  (@0x42214..0x42244) and draws GUI children 17 at (x+3,y) and 18 at (x,y)
 *  iff remainder <= 4. EventMgr_initTextBox @0x48b8c stores 0 into that
 *  counter (@0x48bdc; initBattleTextBox @0x48b54..0x48b5c too), and
 *  MainFrame_Process @0x6e4e8 increments it, wrapping 1001 -> 0. The boot
 *  evtClock already carries those resets; the old per-session paint counter
 *  did not, so a following box inherited the previous box's phase.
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

test('marker phases follow the reset-aware MainFrame counter, not the paint count', { skip: !HAVE }, async () => {
  const boot = await createRoP3Boot({
    renderer: bootRenderer(),
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  boot.session.loadMap(131); // shipped scene with SCR text13: two pages
  const show = (id) => boot.session.execute({ id: 0, pc: 0 }, { opcode: 56, operands: [0, id, 0], offset: 0 });
  const paint = (frameNo = 8) => boot.paintDialogue(boot.session.dialogue.rawText, {
    mode: boot.session.dialogue.mode ?? 0, opcode: 56, frameNo,
  });

  show(13);
  paint();
  await new Promise((resolve) => setTimeout(resolve, 10)); // served i/MGR_GUI decode
  let view = null;
  for (let i = 0; i < 300 && !(view?.revealComplete && view.marker); i += 1) view = paint();
  assert.ok(view.marker, 'the page is fully revealed and has more');
  assert.equal(view.marker.visible, true, 'MainFrame counter 0: children 17+18');

  const phases = [];
  for (let f = 0; f < 12; f += 1) {
    if (f > 0) await boot.renderRoom({ animate: true }); // MainFrame_Process step
    const v = paint();
    phases.push([v.marker.visible, v.marker.cells]);
  }
  // frameNo is deliberately 8 on every paint: only the evtClock phase moves.
  assert.deepEqual(phases, [
    [true, 2], [true, 2], [true, 2], [true, 2], [true, 2],
    [false, 0], [false, 0], [false, 0], [false, 0], [false, 0],
    [true, 2], [true, 2],
  ], '5 on / 5 off from the MainFrame counter (@0x4223c cmp #4), period 10');

  // A normal OK close runs initTextBox @0x48bdc -> counter 0. The next box's
  // marker starts at phase 0 even though the old host paint counter said 8.
  show(2); // single-page "..여긴 대체..?"
  for (let i = 0; i < 20; i += 1) paint();
  assert.equal(boot.dialogueRevealState().complete, true);
  assert.equal(boot.completeDialogueReveal(), 'close');
  boot.session.advanceDialogue();
  show(13);
  view = null;
  for (let i = 0; i < 300 && !(view?.revealComplete && view.marker); i += 1) view = paint();
  assert.equal(view.marker.visible, true, 'initTextBox reset the shared counter to 0');
  assert.equal(view.marker.cells, 2);
});

test('opening hidden-map dialogue blinks marker 5on/5off via MainFrame_Process', { skip: !HAVE }, async () => {
  const boot = await createRoP3Boot({
    renderer: bootRenderer(),
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  const s = boot.session;
  boot.enterScene(0);

  // Advance opening script SCR_M_00 function 0 past byte 26 (hide-map op 0x47)
  // until spoken-line text 6 ("고맙다는 인사를 해야겠어.") at byte 216 is reached.
  for (let i = 0; i < 2000; i += 1) {
    if (s.wait === 'dialogue') {
      if (s.dialogue.rawText.includes('고맙다는')) break;
      s.advanceDialogue();
    } else {
      s.tick();
    }
  }
  assert.equal(s.wait, 'dialogue', 'reached opening dialogue wait');
  assert.ok(s.dialogue.rawText.includes('고맙다는'));

  // Pre-load GUI art and drain typing reveal
  boot.paintDialogue(s.dialogue.rawText);
  await new Promise((resolve) => setTimeout(resolve, 20));
  for (let i = 0; i < 20; i += 1) boot.paintDialogue(s.dialogue.rawText);

  // Over 20 consecutive animated frames while the map is hidden,
  // MainFrame_Process @0x6e4d8 increments counter @0xbf1b0 so
  // EventMgr_drawDnArrow @0x42214..0x42244 blinks exactly 10 frames visible (counter % 10 <= 4).
  let visibleCount = 0;
  for (let f = 0; f < 20; f += 1) {
    await boot.renderRoom({ animate: true });
    const view = boot.paintDialogue(s.dialogue.rawText);
    if (view.marker?.visible) visibleCount += 1;
  }
  assert.equal(visibleCount, 10, '20-frame visible count === 10 (blinks 5 on / 5 off even while map is hidden)');
});

test('input OK between periodic frames does not advance the guest clock (native sequence 0000011111)', { skip: !HAVE }, async () => {
  const boot = await createRoP3Boot({
    renderer: bootRenderer(),
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  const s = boot.session;
  boot.enterScene(0);

  // Advance opening script SCR_M_00 function 0 until spoken-line text 6 ("고맙다는 인사를 해야겠어.")
  for (let i = 0; i < 2000; i += 1) {
    if (s.wait === 'dialogue') {
      if (s.dialogue.rawText.includes('고맙다는')) break;
      s.advanceDialogue();
    } else {
      s.tick();
    }
  }
  assert.equal(s.wait, 'dialogue');

  // Pre-load GUI art
  boot.paintDialogue(s.dialogue.rawText);
  await new Promise((resolve) => setTimeout(resolve, 20));

  // 4 periodic frame paints: MainFrame_Process @0x6e4e0 advances counter 0 -> 4
  for (let f = 0; f < 4; f += 1) {
    await boot.renderRoom({ animate: true });
    boot.paintDialogue(s.dialogue.rawText);
  }

  // Native MainFrame_KeyPressed 0x6da88-0x6daa4 only dispatches the key;
  // OK reveal takes EventMgr_keyPressedInTextBox 0x48c44-0x48c4c and 0x48c88-0x48c90,
  // which updates the cursor without incrementing the MainFrame counter.
  boot.completeDialogueReveal();
  // Input-only repaint does NOT step the logical frame clock:
  await boot.renderRoom({ animate: false });
  boot.paintDialogue(s.dialogue.rawText);

  // The next ten scheduled periodic frames (MainFrame_Process @0x6e4e0-0x6e504):
  // EventMgr_drawDnArrow 0x42214-0x42244 draws iff counter % 10 <= 4.
  // Native phases: frames 5..9 are > 4 (0), frames 10..14 are <= 4 (1) -> 0000011111.
  const phases = [];
  for (let f = 0; f < 10; f += 1) {
    await boot.renderRoom({ animate: true });
    const view = boot.paintDialogue(s.dialogue.rawText);
    phases.push(view.marker?.visible ? 1 : 0);
  }
  assert.equal(phases.join(''), '0000011111', 'marker phases follow native sequence 0000011111 (not 0000111110)');

  // Verify that src/app.js routes input-only repaints without advancing guest clock
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(appSrc, /await rop3PaintRoomAndDialogue\(text,\s*\{\s*page:\s*rop3DialoguePaging\.pageIndex,\s*mode:\s*snap\.dialogue\?\.mode\s*\?\?\s*0,\s*opcode:\s*snap\.dialogue\?\.opcode\s*\?\?\s*null,\s*battleFace:\s*snap\.dialogue\?\.battleFace\s*===\s*true,\s*charId:\s*snap\.dialogue\?\.charId\s*\?\?\s*null,\s*animate:\s*false,\s*\}\);/);
});
