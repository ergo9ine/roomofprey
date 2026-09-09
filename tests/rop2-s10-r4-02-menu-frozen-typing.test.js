/** S10-R4-02: The question body keeps typing while its reference notebook is open.
 *
 * Native rules in libroomofprey2.arm32:
 *  - EventMgr_KeyPressed @0x3d29c:
 *    CLR at 0x3d438..0x3d464 pauses STimer and chapter clock and installs GameMenu_OnMsgOpen(-1).
 *  - GameMenu_Process @0x45988:
 *    A bare `bx lr` (0xe12fff1e): no EventMgr_tickMovie or textbox service.
 *  - GameMenu_Render @0x49918:
 *    0x4991c..0x4993c calls drawBack, drawTitleIcon, drawCancel and touch processing only;
 *    no EventMgr textbox tick. The char/keyword elements likewise replace the event owner.
 *  - EventMgr_tickTextBox @0x3dc94:
 *    Typing occurs only when EventMgr_tickMovie reaches the select arm at 0x3dfb8..0x3dfc8;
 *    that owner is suspended while GameMenu is installed.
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

test('S10-R4-02: ELF pins GameMenu_Process is bx lr and GameMenu_Render lacks EventMgr_tickTextBox', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);

  // GameMenu_Process @0x45988 is bare `bx lr` (0xe12fff1e)
  assert.equal(u32(0x45988), 0xe12fff1e, '0x45988: bx lr (GameMenu_Process is a no-op)');

  // GameMenu_Render @0x49918 does not call EventMgr_tickTextBox (0x3dc94)
  for (let va = 0x49918; va < 0x49968; va += 4) {
    const insn = u32(va);
    if (((insn >>> 24) & 0x0f) === 0x0b) {
      const imm24 = (insn & 0x00ffffff) << 8 >> 6;
      const target = (va + 8 + imm24) >>> 0;
      assert.notEqual(target, 0x3dc94, `0x${va.toString(16)} should not call EventMgr_tickTextBox`);
    }
  }
});

test('S10-R4-02: question body cursor freezes while in-game notebook is open', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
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
  boot.enterScene(2);
  s.wait = null;
  s.dialogue = null;
  s.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 65, operands: Uint8Array.from([15, 104, 105, 106, 0, 1]), offset: 79 }] }];
  s.tick(0);
  assert.equal(s.wait, 'select');

  // Frame 0: arm box
  boot.advanceRoomTick();
  let state = boot.dialogueRevealState();
  assert.equal(state.typed, 0, 'frame 0: cursor 0');

  // Frame 1: types 5 bytes ('}나는')
  boot.advanceRoomTick();
  state = boot.dialogueRevealState();
  assert.equal(state.typed, 5, 'frame 1: cursor 5');
  assert.equal(state.complete, false, 'frame 1: incomplete');

  // Now simulate 4 frames of notebook being open.
  // In the APK, GameMenu suspends EventMgr, so typing does not advance.
  // Test both advanceRoomTick({ menu: true }) and setMenuOpenGate(() => true).
  let menuOpen = true;
  boot.setMenuOpenGate(() => menuOpen);
  for (let i = 0; i < 4; i++) {
    if (i % 2 === 0) boot.advanceRoomTick();
    else boot.advanceRoomTick({ menu: true });
    state = boot.dialogueRevealState();
    assert.equal(state.typed, 5, `menu frame ${i}: cursor must stay frozen at 5`);
    assert.equal(state.complete, false, `menu frame ${i}: must remain incomplete`);
  }

  // Resume normal room ticks (menu closed):
  menuOpen = false;
  boot.advanceRoomTick();
  state = boot.dialogueRevealState();
  assert.equal(state.typed, 7, 'after menu close frame 1: types .. (cursor 7)');

  boot.advanceRoomTick();
  state = boot.dialogueRevealState();
  assert.equal(state.typed, 8, 'after menu close frame 2: finishes (cursor 8)');
  assert.equal(state.complete, true, 'after menu close frame 2: complete');
});
