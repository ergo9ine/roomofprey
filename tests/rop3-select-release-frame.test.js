/** Pack-3 choice close: the native popup-RELEASE frame before the resume.
 *
 *  Native EventMgr_drawSelect @0x491e0 tests the close phase at DRAW ENTRY
 *  (@0x491f8 `ldr r2,[r3,#0x1c]; cmp r2,#8; beq 0x49450`). Phase 8 is reached
 *  by the previous draw's even-frame tail (@0x49418-0x4941c); the frame that
 *  then starts at phase 8 only runs `bl EventMgr_closeEvtPopup @0x419d8`
 *  (@0x49450) and returns (@0x4946c-@0x49470). EventMgr_tickMovie's
 *  isSelectPopup poll @0x4a0a8 runs BEFORE that same frame's draw, so the
 *  release frame is still BUSY and the interpreter continues on the frame
 *  AFTER it (@0x4a0b0 beq -> movie class free -> EventMgr_tick resume).
 *
 *  Port defect: advanceGameTime resumed (finishSelectResume) on the first
 *  select frame with closePhase >= 8, i.e. one gameplay frame early.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('guest words: phase 8 at draw entry releases the popup and returns', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x491f8, 0xe593201c, 'drawSelect: ldr r2,[r3,#0x1c] (close phase)'],
    [0x491fc, 0xe3520008, 'drawSelect: cmp r2,#8'],
    [0x49200, 0x0a000092, 'drawSelect: beq 0x49450 (release arm)'],
    [0x49450, 0xebffe160, 'drawSelect: bl EventMgr_closeEvtPopup'],
    [0x4946c, 0xe28dd034, 'drawSelect: add sp,sp,#0x34'],
    [0x49470, 0xe8bd8ff0, 'drawSelect: pop {...,pc} (release frame draws nothing)'],
    [0x4a0a8, 0xebffde60, 'tickMovie: bl EventMgr_isSelectPopup (before the draw)'],
    [0x4a0b0, 0x0affffae, 'tickMovie: beq 0x49f70 (popup gone -> interpreter continues)'],
    [0x419ec, 0xe1c211ba, 'closeEvtPopup: strh -1,[em,#0x1a]'],
    [0x419f0, 0xe5c21018, 'closeEvtPopup: strb -1,[em,#0x18]'],
    [0x4945c, 0xe5d32075, 'drawSelect release arm: ldrb r2,[r3,#0x75] (battle/select latch)'],
    [0x49460, 0xe3520000, 'drawSelect release arm: cmp r2,#0'],
    [0x49464, 0x13a02000, 'drawSelect release arm: movne r2,#0'],
    [0x49468, 0x15c32075, 'drawSelect release arm: strbne r2,[r3,#0x75] (clear on the release draw)'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

/** Map 0 entry -> function 0 = one op87 [0][labels 1,2,3][group 0]. */
function selectSession(hex = '570001020300') {
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

test('the closing choice spends one release frame before the script resumes', () => {
  const s = selectSession();
  assert.equal(s.wait, 'select');
  s.moveSelectCursor(0 - s.select.selected);
  s.beginSelectConfirm(0, s.select.id);
  assert.equal(s.select.confirmed, true);

  let guard = 0;
  while (s.select !== null && s.select.closePhase < 8 && guard < 80) { s.tick(50); guard += 1; }
  assert.equal(s.select?.closePhase, 8, 'the fade reached phase 8');
  assert.equal(s.wait, 'select', 'still parked on the choice');

  // Frame 15: EventMgr_drawSelect enters at phase 8 -> closeEvtPopup and
  // return. The frame's tickMovie poll was BUSY, so the script stays parked.
  s.tick(50);
  assert.equal(s.wait, 'select', 'the release frame does NOT resume the interpreter');
  assert.notEqual(s.select, null, 'the popup descriptor is still owned until the next frame');
  assert.equal(s.select.released, true, 'closeEvtPopup ran on this draw');

  // Frame 16: the poll now sees no select popup and the interpreter resumes.
  s.tick(50);
  assert.equal(s.select, null, 'the choice was released');
  assert.notEqual(s.wait, 'select', 'the script resumed on the frame after the release');
});

test('the release draw clears the battle-select latch before the script resumes', () => {
  // Function 0 = op87 [0][labels 1,2,3][group 0] followed by a second op87
  // [0][labels 4,5,6][group 0]. setSelect's battle arm sets the +0x75 latch
  // when it opens (rop3BattleSelectOpen), so the first choice opens with
  // e75=1; drawSelect's release arm clears it (@0x4945c-@0x49468), and the
  // resumed script's own second op87 must arm it again.
  const s = selectSession('570001020300570004050600');
  assert.equal(s.wait, 'select');
  assert.equal(s.faces3.bt.e75, 1, 'op87 armed the battle-select latch');
  const firstId = s.select.id;

  s.moveSelectCursor(0 - s.select.selected);
  s.beginSelectConfirm(0, s.select.id);
  let guard = 0;
  while (s.select !== null && s.select.closePhase < 8 && guard < 80) { s.tick(50); guard += 1; }
  assert.equal(s.select?.closePhase, 8);

  // Frame 15: drawSelect enters at phase 8; 0x49450 closes the popup and
  // @0x4945c-@0x49468 clears the battle latch on THIS draw.
  s.tick(50);
  assert.equal(s.wait, 'select', 'the release frame keeps the choice parked');
  assert.equal(s.select.released, true);
  assert.equal(s.faces3.bt.e75, 0, 'e75 cleared on the release draw (drawSelect @0x4945c-@0x49468)');

  // Frame 16: the interpreter resumes and the next op87 opens choice #2.
  s.tick(50);
  assert.equal(s.wait, 'select');
  assert.notEqual(s.select.id, firstId, 'the script resumed into the second choice');
  assert.equal(s.faces3.bt.e75, 1, 'the resumed script re-armed e75; no post-pump clear may clobber it');
});
