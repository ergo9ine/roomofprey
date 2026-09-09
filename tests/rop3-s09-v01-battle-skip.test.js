/**
 * S09-V01 — Skipping battle text desynchronizes the portrait/blink clock by one step.
 *
 * Native:
 * - EventMgr_KeyPressed @0x49760-@0x49868: '#' during battle text (em+0x74 != 0 @0x49764)
 *   runs bl initBattleTextBox @0x48b10 at key time before setting skip=1 (@0x4976c-@0x49774);
 *   talk text sets skip only.
 * - EventMgr_initBattleTextBox @0x48b10: bl MainFrame_Get @0x48b54, str 0,[r0] @0x48b5c zeroes
 *   MainFrame[0] at key time, and clears cursor/page/len/dwell.
 * - EventMgr_movieSkip @0x49964: Classes 44/45 (battle text) branch to @0x49b6c (drawText + return 1,
 *   NO initTextBox); classes 48/54/55/56 branch to @0x49b78 (initTextBox + return 1).
 * - MainFrame_Process @0x6e4d8: MainFrame[0] + 1 every frame, including skip frames.
 * - Clock parity: Clock is 0 at key time, 1 at end of first skip frame, and +1/frame after.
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

test('S09-V01: battle text skip zeroes clock at key time and steps to 1 on first skip frame', { skip: !HAVE }, async () => {
  const boot = await createRoP3Boot({
    renderer: createSinkRenderer(),
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  const s = boot.session;
  s.loadMap(131);

  // Set up an active battle text wait (opcode 45 / battleFace: true)
  s.dialogue = { rawText: 'Battle text line', opcode: 45, battleFace: true, mode: 0 };
  s.wait = 'dialogue';
  s._mainFrameCount = 5;

  // Initial paint so boot dialogueBox is active:
  boot.paintDialogue(s.dialogue.rawText);

  // Press '#' to skip at key time:
  // Native EventMgr_KeyPressed @0x49864 runs initBattleTextBox @0x48b10, zeroing MainFrame[0] at key time
  s.setSkipEvent(true);
  assert.equal(s._mainFrameCount, 0, 'MainFrame count must be zeroed at key time on battle skip');
  assert.equal(boot.evtClockNo(), 0, 'Boot evtClock must be zeroed at key time on battle skip');

  // First skip frame tick:
  // MainFrame_Process @0x6e4d8 steps counter 0 -> 1.
  // EventMgr_movieSkip @0x49b6c for class 45 only draws text and does NOT call initTextBox.
  s.tick(50);
  boot.stepDialogueSkipClock();
  assert.equal(s._mainFrameCount, 1, 'MainFrame count must step from 0 to 1 on first skip frame');
  assert.equal(boot.evtClockNo(), 1, 'Boot evtClock must step from 0 to 1 on first skip frame');

  // Second skip frame tick:
  s.tick(50);
  boot.stepDialogueSkipClock();
  assert.equal(s._mainFrameCount, 2, 'MainFrame count steps to 2 on second skip frame');
  assert.equal(boot.evtClockNo(), 2, 'Boot evtClock steps to 2 on second skip frame');

  // Normal talk text skip: does not run initBattleTextBox at key time, but runs initTextBox in movieSkip drain
  s.dialogue = { rawText: 'Normal talk text', opcode: 48, battleFace: false, mode: 0 };
  s.wait = 'dialogue';
  s._mainFrameCount = 5;
  s.setSkipEvent(true);
  assert.equal(s._mainFrameCount, 5, 'Normal dialogue does not zero clock at key time');
  s.tick(50);
  assert.equal(s._mainFrameCount, 0, 'Normal dialogue skip calls initTextBox in movieSkip, zeroing clock to 0');
});

test('S09-V01: shipped battle inter-line delay skip zeroes clock at key time and synchronizes on first skip frame', { skip: !HAVE }, async () => {
  const boot = await createRoP3Boot({
    renderer: createSinkRenderer(),
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  const s = boot.session;

  // Shipped SCR_M_09 F42: active battle with eight op45 lines followed by op13(10) delay at +60
  boot.enterScene(9);
  s.wait = null;
  s.dialogue = null;
  s.funcQueue = [{ id: 42, pc: 0, instructions: s.decodeFunction(s.mapsById.get(9), 42) }];
  s.skipping = false;
  s.pump();

  for (let i = 0; i < 1000 && s.wait !== 'delay'; i += 1) {
    if (s.wait === 'dialogue') {
      boot.tickDialogueReveal();
      s.advanceDialogue();
    }
    s.tick(50);
  }
  assert.equal(s.wait, 'delay', 'reached shipped battle delay');
  assert.equal(s.faces3?.bt?.e74, 1, 'battle active flag em+0x74 is set');

  // Step two delay frames with room render:
  for (let i = 0; i < 2; i += 1) {
    s.tick(50);
    boot.stepDialogueSkipClock();
  }
  assert.ok(s._mainFrameCount > 0, 'VM clock is positive before skip');
  assert.ok(boot.evtClockNo() > 0, 'boot clock is positive before skip');

  // Key-time '#' skip during battle delay:
  // Native EventMgr_KeyPressed @0x49760-@0x49768 tests em+0x74 != 0 and calls initBattleTextBox @0x48b10,
  // zeroing MainFrame[0] at key time regardless of opcode/wait.
  s.setSkipEvent(true);
  assert.equal(s._mainFrameCount, 0, 'MainFrame count must be zeroed at key time during battle delay');
  assert.equal(boot.evtClockNo(), 0, 'Boot evtClock must be zeroed at key time during battle delay');

  // First skip frame:
  s.tick(50);
  boot.stepDialogueSkipClock();
  assert.equal(s._mainFrameCount, 1, 'MainFrame count steps to 1 on first skip frame');
  assert.equal(boot.evtClockNo(), 1, 'Boot evtClock steps to 1 on first skip frame');
});
