/** S10-R4-01: Timeout confirms after the current frame finishes typing the question body.
 *
 * Native rules in libroomofprey2.arm32:
 *  - EventMgr_Render @0x3fb08:
 *    0x3fb5c calls EventMgr_tickEvent (@0x3fa04) -> EventMgr_tickMovie (@0x3dcf8).
 *    Opcode 64/65 arm at 0x3dfb8..0x3dfc8 checks EventMgr_isSelectPopup (@0x397d8) and
 *    calls EventMgr_tickTextBox (@0x3dc94) before returning busy (r0=1).
 *    drawText runs at 0x3fdf4, and drawSelect follows at 0x3fc04.
 *  - EventMgr_drawSTimer @0x3d484 (called from EventMgr_drawSelect @0x3db2c):
 *    Timeout sets closePhase=1 at 0x3d760 and tails to EventMgr_keyPressedInTextBox at 0x3d770.
 *    keyPressedInTextBox (0x3d230..0x3d250) reads the already-ticked cursor;
 *    if cursor reaches the end of text, it closes the body via EventMgr_initTextBox (@0x3a3b8).
 *  - EventMgr_initTextBox @0x3a3b8:
 *    Closing writes textId=-1 at 0x3a3ec, cursor=0 at 0x3a3f8, and MainFrame[0]=0 at 0x3a410.
 *  - EventMgr_drawSelect @0x3dc00..0x3dc20:
 *    After drawSTimer returns, drawSelect tests (MainFrame[0] & 1) == 0 at 0x3dc00;
 *    since MainFrame[0] was zeroed, it increments closePhase from 1 to 2.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRoP2Boot } from '../src/game/rop2/boot.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'));

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

test('S10-R4-01: ELF pins EventMgr_Render tickEvent->tickTextBox before drawSelect and drawSTimer timeout close', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // EventMgr_Render @0x3fb5c calls EventMgr_tickEvent @0x3fa04
  assert.equal(blTarget(0x3fb5c), 0x3fa04, '0x3fb5c: bl EventMgr_tickEvent');
  // EventMgr_Render @0x3fc04 calls EventMgr_drawSelect @0x3d8fc
  assert.equal(blTarget(0x3fc04), 0x3d8fc, '0x3fc04: bl EventMgr_drawSelect');

  // EventMgr_tickMovie @0x3dfb8..0x3dfc4: select arm checks isSelectPopup and calls tickTextBox
  assert.equal(blTarget(0x3dfb8), 0x397d8, '0x3dfb8: bl EventMgr_isSelectPopup');
  assert.equal(blTarget(0x3dfc4), 0x3dc94, '0x3dfc4: bl EventMgr_tickTextBox');

  // EventMgr_drawSelect @0x3db2c calls EventMgr_drawSTimer @0x3d484
  assert.equal(blTarget(0x3db2c), 0x3d484, '0x3db2c: bl EventMgr_drawSTimer');

  // EventMgr_drawSTimer @0x3d770 tails to EventMgr_keyPressedInTextBox @0x3d1f8
  const insn3d770 = u32(0x3d770);
  assert.equal((insn3d770 >>> 24) & 0x0f, 0x0a, 'expected B at 0x3d770');
  const imm24 = (insn3d770 & 0x00ffffff) << 8 >> 6;
  const target3d770 = (0x3d770 + 8 + imm24) >>> 0;
  assert.equal(target3d770, 0x3d1f8, '0x3d770: b EventMgr_keyPressedInTextBox');

  // EventMgr_initTextBox @0x3a410 stores 0 into MainFrame[0]
  assert.equal(u32(0x3a410), 0xe5805000, '0x3a410: str r5, [r0] (MainFrame[0] = 0)');
});

test('S10-R4-01: choice body finishes typing on timeout frame before timer commit closes and zeroes MainFrame', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    globalAlpha: 1,
    fillStyle: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    rect() {},
    fill() {},
    roundRect() {},
    fillText() {},
    fillRect() {},
    drawImage() {},
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src) {
      const d = dims.get(src) ?? { width: 1, height: 1 };
      const p = Promise.resolve({ __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) });
      renderer.cache.set(src, p);
      return p;
    },
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(ASSETS, name)),
    href: 'http://localhost/?game=2',
  });

  const s = boot.session;
  // Shipped site: SCR_M_02 F25 @ 79 timed choice opcode 65 [15, 104, 105, 106, 0, 1]
  // body text 104 is '}나는..&' (8 CP949 bytes). Normal typing cursors are 5, 7, 8.
  // Condition 7 checks useItemEq(9) then calls function 25.
  boot.enterScene(2);
  s.wait = null;
  s.dialogue = null;
  s.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 65, operands: Uint8Array.from([15, 104, 105, 106, 0, 1]), offset: 79 }] }];
  s.tick(0);
  assert.equal(s.wait, 'select');
  assert.equal(s.select.timerTotalSec, 15);

  // Frame 0 (creation): arm box
  boot.advanceRoomTick();
  let state = boot.dialogueRevealState();
  assert.equal(state.typed, 0, 'frame 0: cursor 0');

  // Frame 1: types 5 bytes ('}나는')
  boot.advanceRoomTick();
  state = boot.dialogueRevealState();
  assert.equal(state.typed, 5, 'frame 1: cursor 5');

  // Frame 2: types 7 bytes ('..')
  boot.advanceRoomTick();
  state = boot.dialogueRevealState();
  assert.equal(state.typed, 7, 'frame 2: cursor 7');
  assert.equal(state.complete, false, 'frame 2: still incomplete at cursor 7 (pageLen 8)');

  // Now simulate timeout on frame 3:
  // Advance timer beyond limit (15s = 15000ms).
  // Native rule: this frame first types 7 -> 8 (finishing the body),
  // then drawSTimer expires and sends OK.
  // OK on finished body (cursor 8 >= pageLen 8) closes the box:
  // lastKey='close', dialogue.closed=true, MainFrame[0]=0, and closePhase becomes 2.
  s.select.timerElapsedMs = 15000;
  // Frame 3 head step:
  s.tick(50); // triggers advanceGameTime -> _drawRoP2SelectTimer -> timeout commit
  boot.advanceRoomTick();

  state = boot.dialogueRevealState();
  assert.equal(state.lastKey, 'close', 'timeout commit must close the completed body (not reveal)');
  assert.equal(s.dialogue.closed, true, 'dialogue must be closed');
  assert.equal(s.gameFrameCount, 0, 'closing body zeroes MainFrame[0] (@0x3a410)');
  assert.equal(s.select.closePhase, 2, 'even MainFrame starts close fade at phase 2 (@0x3dc00..0x3dc20)');
});
