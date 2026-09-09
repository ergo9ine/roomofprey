/** Pack-2 (RoP2) select commit native parity, pinned to the guest
 * (.analysis/rop2/native/assets/guest/libroomofprey2.arm32):
 *   S1 both commits end in `b EventMgr_keyPressedInTextBox` — the OK/tap arm
 *      (EventMgr_KeyPressed @0x3d3dc) and the expiry (drawSTimer @0x3d770):
 *      the select BODY box takes that OK. Typing → typed out; the last page →
 *      initTextBox (+0x7e := -1 @0x3a3ec, so isTalkState @0x39570 fails and
 *      EventMgr_Render skips drawText @0x3fbec) — the question box vanishes
 *      at the commit instead of riding the whole close fade.
 *   S2 initTextBox zeroes MainFrame[0] (@0x3a408-0x3a410), the word the close
 *      fade steps on (@0x3dc00 `tst #1`).
 *   S3 drawSelect draws the phase, THEN steps it at its tail (@0x3dc1c);
 *      phase 8 closes at the next head (@0x3d91c) and is never drawn — the
 *      port painted phase 8 as the open select for one frame.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { describeRoP2SelectDraw, rop2SelectGeometryFromTexts } from '../src/render/rop2/select.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const ASSETS2 = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS2, 'maps.json')) && fs.existsSync(path.join(ASSETS2, 'manifest.json'));

test('guest words: the commit tail calls, the MainFrame reset and the fade tail', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x3d3cc, 0xe583201c, 'OK arm: str #1,[sel,#0x1c]'],
    [0x3d3dc, 0xeaffff85, 'OK arm: b EventMgr_keyPressedInTextBox'],
    [0x3d760, 0xe584301c, 'expiry: str #1,[sel,#0x1c]'],
    [0x3d770, 0xeafffea0, 'expiry: b EventMgr_keyPressedInTextBox'],
    [0x3a3ec, 0xe1c477be, 'initTextBox: strh -1,[em,#0x7e] — talk state off'],
    [0x3a408, 0xebffd083, 'initTextBox: bl MainFrame_Get'],
    [0x3a410, 0xe5805000, 'initTextBox: str #0,[MainFrame] — MainFrame[0] := 0'],
    [0x39580, 0xe1d207be, 'isTalkState: ldrh [em,#0x7e]'],
    [0x3fbec, 0xebffe65f, 'EventMgr_Render: bl isTalkState'],
    [0x3fbf4, 0x0a000079, 'beq → drawText only for a talk state'],
    [0x3d91c, 0xe3520008, 'drawSelect head: cmp +0x1c,#8 → closeEvtPopup'],
    [0x3dc00, 0xe3130001, 'drawSelect tail: tst MainFrame[0],#1'],
    [0x3dc1c, 0x92833001, 'drawSelect tail: addls +0x1c,#1 (after the rows are drawn)'],
  ];
  for (const [addr, w, why] of pins) assert.equal(BIN.readUInt32LE(addr), w, `${addr.toString(16)}: ${why}`);
});

function bare() {
  return new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP2_PACK, clearCount: 0 });
}
function openSelect(s, timer = 0) {
  s.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 64, operands: Uint8Array.from([timer, 0, 1, 2, 3, 40, 41, 42]), offset: 0 }] }];
  s.pump();
  assert.equal(s.wait, 'select');
}
function fadeFrames(s) {
  const seen = [];
  for (let f = 0; f < 20 && s.wait === 'select'; f += 1) {
    s.tick(50);
    seen.push(s.wait === 'select' ? s.select.closePhase : 'closed');
  }
  return seen;
}

test('S3: the close fade paints 1,1,2,2,…,7,7 and closes — phase 8 is never painted', () => {
  const s = bare();
  openSelect(s);
  let keyed = 0;
  s.onSelectCommitKey = () => { keyed += 1; s.gameFrameCount = 0; }; // the body box closed (initTextBox)
  s.beginSelectConfirm(0, s.select.id);
  assert.equal(keyed, 1, 'the commit hands its OK to the body box (@0x3d3dc)');
  assert.deepEqual(fadeFrames(s), [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 'closed']);
  // odd MainFrame at the key (the body kept typing): the first tail steps
  const o = bare();
  openSelect(o);
  o.gameFrameCount = 1;
  o.beginSelectConfirm(0, o.select.id);
  const seq = fadeFrames(o);
  assert.deepEqual(seq, [1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 'closed']);
  assert.ok(!seq.includes(8));
  // what phase 8 WOULD paint: the open look — the frame the old order showed
  const geometry = rop2SelectGeometryFromTexts(['a', 'b', 'c']);
  const open = describeRoP2SelectDraw({ geometry, texts: ['a', 'b', 'c'], sel: 0, closePhase: 0 });
  const eight = describeRoP2SelectDraw({ geometry, texts: ['a', 'b', 'c'], sel: 0, closePhase: 8 });
  assert.deepEqual(eight.draws, open.draws);
});

test('S1/S2: the expiry takes the body OK first, then its same-frame tail steps 1 → 2 on an even MainFrame', () => {
  const s = bare();
  openSelect(s, 15);
  let keyed = 0;
  s.onSelectCommitKey = () => { keyed += 1; s.gameFrameCount = 0; };
  s.gameFrameCount = 6; // the expiry frame will run at MainFrame 7 (odd) unless the body close zeroes it
  assert.equal(s.advanceGameTime(14001), 'timeout');
  assert.equal(keyed, 1, 'drawSTimer @0x3d770 → keyPressedInTextBox');
  assert.equal(s.select.closePhase, 2, 'the reset word is even: this frame\'s tail steps');
  assert.deepEqual(fadeFrames(s), [2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 'closed']);
  const k = bare();
  openSelect(k, 15);
  k.onSelectCommitKey = () => {}; // the body box did not close (still typing)
  k.gameFrameCount = 6;
  k.advanceGameTime(14001);
  assert.equal(k.select.closePhase, 1, 'MainFrame 7 is odd: no tail step this frame');
});

function makeBootRenderer() {
  const base = new URL('../public/assets2/', import.meta.url);
  const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', base), 'utf8'));
  const dims = new Map(manifest.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {}, fillRect() {}, drawImage() {}, fillText() {},
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }; },
    putImageData() {},
  };
  const renderer = {
    ctx,
    async loadImage(src) {
      const dim = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: dim.width, height: dim.height, px: new Uint8ClampedArray(dim.width * dim.height * 4) };
    },
  };
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(new URL(name, base), 'utf8'));
  return { renderer, fetchJson };
}
async function bootAtOpeningSelect() {
  const { renderer, fetchJson } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  for (let n = 0; n < 5000 && s.wait !== 'select'; n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.wait, 'select', 'the opening tutorial select');
  return boot;
}

test('S1: a typed-out body closes at the commit — nothing of the box paints under the fade', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const boot = await bootAtOpeningSelect();
  const s = boot.session;
  boot.tickDialogueReveal(); // arm the body box (the frame it is first seen)
  for (let i = 0; i < 40 && !boot.dialogueRevealState().complete; i += 1) boot.tickDialogueReveal();
  const typed = boot.dialogueRevealState();
  assert.deepEqual([typed.complete, typed.pageCount], [true, 1]);
  const before = boot.paintDialogue(s.dialogue.rawText);
  assert.ok(before.drawn === typed.glyphs && before.flag === true, `the question box stands before the commit: ${JSON.stringify([before.drawn, before.flag])}`);
  s.gameFrameCount = 5;
  s.beginSelectConfirm(0, s.select.id);
  assert.equal(boot.dialogueRevealState().lastKey, 'close', 'keyPressedInTextBox @0x3d288 → initTextBox');
  assert.equal(s.gameFrameCount, 0, 'MainFrame[0] := 0 (@0x3a410)');
  const after = boot.paintDialogue(s.dialogue.rawText);
  assert.deepEqual([after.drawn, after.origin, after.face, after.nameBox], [0, null, null, null], 'drawText is skipped (@0x3fbec)');
  assert.equal(s.wait, 'select', 'the popup itself fades on');
  assert.equal(boot.tickDialogueReveal(), true, 'the fade frame still repaints');
});

test('S1: a body still typing is typed out by the commit OK and stays up', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const boot = await bootAtOpeningSelect();
  const s = boot.session;
  for (let i = 0; i < 3; i += 1) boot.tickDialogueReveal();
  const st = boot.dialogueRevealState();
  assert.ok(st.armed && st.cursor < st.glyphs, 'mid-typing');
  s.gameFrameCount = 5;
  s.beginSelectConfirm(1, s.select.id);
  assert.equal(boot.dialogueRevealState().lastKey, 'reveal', 'isProceedTalk → +0x88 := +0x8c (@0x3d270)');
  assert.equal(s.gameFrameCount, 5, 'no initTextBox, MainFrame untouched');
  const after = boot.paintDialogue(s.dialogue.rawText);
  assert.equal(after.drawn, st.glyphs, 'the whole page is drawn under the fade');
});

test('S02-06: EventMgr_drawSelect @0x3d8fc phase 8 retirement closes choice at frame 15, resumes script opcode 21 at frame 16, and chained event starts at frame 17', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  // EventMgr_Render @0x3fb08 calls tickEvent @0x3fb5c before drawSelect @0x3fc04.
  // drawSelect phase 8 @0x3d918 closes popup (closeEvtPopup @0x39780) on the render tail.
  // Frame 15 closes the choice popup without pumping script;
  // Frame 16 services tickEvent, executes next opcode (op21 yield @0x3ec78);
  // Frame 17 services op21 yield (@0x3fa30-0x3fa58), starting chained event condition 14 -> F44 -> op43 dialogue.
  const { loadRoP2Scenario } = await import('../src/game/rop2/scenario.js');
  const json = JSON.parse(fs.readFileSync(path.join(ASSETS2, 'maps.json')));
  const sc = loadRoP2Scenario(json);
  const maps = [];
  for (const scene of sc.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  const dims = new Map([[0, { w: 275, h: 206 }], [2, { w: 275, h: 206 }]]);
  const s = new RoP2GameSession({ maps, sprites: [], imageDimensions: dims, gamePack: ROP2_PACK, clearCount: 0 });
  s.loadMap(2);
  const m2 = maps.find(m => m.id === 2);
  s.funcQueue.push({ id: 25, pc: 0, instructions: s.decodeFunction(m2, 25) });
  s.pump();
  let step = 0;
  while (s.wait !== 'select' && step++ < 300) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.wait, 'select');
  assert.equal(s.select.timerTotalSec, 15);

  s.onSelectCommitKey = () => { s.gameFrameCount = 0; };
  s.beginSelectConfirm(0, s.select.id);
  s.effects = [];
  const frames = [];
  for (let f = 1; f <= 18; f++) {
    s.tick(50);
    frames.push({ frame: f, wait: s.wait, effects: s.effects.map(e => e.type) });
    s.effects = [];
  }
  // Frames 1..14: choice close fade
  for (let f = 1; f <= 14; f++) {
    assert.equal(frames[f - 1].wait, 'select', `frame ${f} is still fading select`);
  }
  // Frame 15: closes choice, selectResume effect emitted, no script opcode executed
  assert.equal(frames[14].wait, null, 'frame 15 retired the choice popup');
  assert.deepEqual(frames[14].effects, ['selectResume']);

  // Frame 16: next tick executes opcode 21, which yields (wait: yield)
  assert.equal(frames[15].wait, 'yield', 'frame 16 executed opcode 21 and parked on yield');
  assert.deepEqual(frames[15].effects, ['eventDispatch']);

  // Frame 17: services opcode 21 yield, begins target event (condition 14 -> F44 -> op43 textbox)
  assert.equal(frames[16].wait, 'dialogue', 'frame 17 started chained event dialogue');
  assert.ok(frames[16].effects.includes('textbox'));
});
