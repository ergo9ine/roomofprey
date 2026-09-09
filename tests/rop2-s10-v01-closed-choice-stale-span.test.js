/** S10-V01: Closed choice bodies retain an obsolete page span through the fade and change the next dialogue OK.
 *
 * Native rules in libroomofprey2.arm32:
 *  - EventMgr_tickMovie @0x3dfb8..0x3dfc8:
 *    During select close-fade frames (closePhase 1..8), popup check (EventMgr_isSelectPopup @0x397d8)
 *    returns 1 and EventMgr_tickMovie unconditionally calls EventMgr_tickTextBox @0x3dc94 at 0x3dfc4.
 *  - EventMgr_tickTextBox @0x3dc94:
 *    Calls EventMgr_setCurLineLength @0x3d140 at 0x3dcc8 / 0x3dce0.
 *  - EventMgr_setCurLineLength @0x3d140:
 *    Calls HF_GetByteLenPrintable @0x526f0 at 0x3d170. Because textId is -1 (closed box),
 *    total length is 0, so HF_GetByteLenPrintable returns 0.
 *    0x3d178: str r0, [r4, #0x8c] stores 0 into +0x8c (pageLen).
 *    0x3d1a0: str r0, [r4, #0x88] stores 0 into +0x88 (cursor).
 *  - EventMgr_keyPressedInTextBox @0x3d1f8:
 *    0x3d230 calls EventMgr_isProceedTalk @0x39598, which compares cursor (+0x88) and pageLen (+0x8c).
 *    When cursor >= pageLen (0 >= 0 for the newly installed text before its first tick),
 *    isProceedTalk returns 0 (page complete).
 *    0x3d238 takes the fall-through page branch (0x3d23c..0x3d268), calling setCurLineLength
 *    to measure the first page, and stores 0 into cursor (+0x88) at 0x3d268.
 *    Therefore, the first early OK before typing begins does NOT reveal the text; it turns page
 *    and keeps cursor at 0.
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

test('S10-V01: ELF pins EventMgr_tickMovie calling tickTextBox during fade, setCurLineLength storing 0 into pageLen/cursor, and isProceedTalk cursor/pageLen comparison', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // EventMgr_tickMovie @0x3dfb8..0x3dfc4: select arm calls tickTextBox @0x3dc94
  assert.equal(blTarget(0x3dfc4), 0x3dc94, '0x3dfc4: bl EventMgr_tickTextBox');

  // EventMgr_setCurLineLength @0x3d178 stores printable length into [r4, #0x8c] (pageLen)
  assert.equal(u32(0x3d178), 0xe584008c, '0x3d178: str r0, [r4, #0x8c]');

  // EventMgr_setCurLineLength @0x3d1a0 stores clamped next cursor into [r4, #0x88] (cursor)
  assert.equal(u32(0x3d1a0), 0xe5840088, '0x3d1a0: str r0, [r4, #0x88]');

  // EventMgr_keyPressedInTextBox @0x3d230 calls EventMgr_isProceedTalk @0x39598
  assert.equal(blTarget(0x3d230), 0x39598, '0x3d230: bl EventMgr_isProceedTalk');

  // EventMgr_isProceedTalk @0x395a8 loads cursor [r2, #0x88], 0x395ac loads pageLen [r2, #0x8c], 0x395b0 cmp r0, r3
  assert.equal(u32(0x395a8), 0xe5920088, '0x395a8: ldr r0, [r2, #0x88]');
  assert.equal(u32(0x395ac), 0xe592308c, '0x395ac: ldr r3, [r2, #0x8c]');
  assert.equal(u32(0x395b0), 0xe1500003, '0x395b0: cmp r0, r3');
});

test('S10-V01: choice fade ticks closed textbox to 0 pageLen, preventing premature reveal on next dialogue early OK', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    globalAlpha: 1,
    fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {},
    beginPath() {}, rect() {}, fill() {}, roundRect() {},
    fillText() {}, fillRect() {}, drawImage() {},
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
  // Shipped site: SCR_M_00 F24 basic-controls choice opcode 65
  // body text has 38 CP949 bytes
  boot.enterScene(0);
  s.wait = null;
  s.dialogue = null;
  s.funcQueue = [{
    id: 0, pc: 0,
    instructions: [
      { opcode: 65, operands: Uint8Array.from([0, 118, 10, 11, 2, 3]), offset: 431 },
    ],
  }];
  s.tick(0);
  assert.equal(s.wait, 'select');

  // Frame 0: arm box
  boot.advanceRoomTick();
  // Frame 1: typing begins, pageLen becomes 38
  boot.advanceRoomTick();
  assert.equal(boot.dialogueRevealState().pageLen, 38, 'choice body has 38 byte page span');

  // Let choice body finish typing
  while (!boot.dialogueRevealState().complete) {
    boot.advanceRoomTick();
  }
  assert.equal(boot.dialogueRevealState().typed, 38, 'choice body fully typed out');

  // Confirm choice with OK (beginSelectConfirm)
  s.beginSelectConfirm(0);
  assert.equal(s.select.closePhase, 1, 'close fade starts at phase 1');

  // Step through fade frames
  while (s.wait === 'select') {
    s.tick(50);
    boot.advanceRoomTick();
    if (s.wait === 'select') {
      assert.equal(boot.dialogueRevealState().pageLen, 0, 'closed body pageLen must be reset to 0 during fade frames');
    }
  }

  // Now next dialogue arrives (shipped continuation text 119: opcode 44)
  s.wait = 'dialogue';
  s.dialogue = { opcode: 44, rawText: '{[튜토리얼]&;메뉴 사용.', closed: false };

  // Before any typing tick (advanceRoomTick), an early OK key arrives:
  // In native APK, because pageLen was reset to 0 during select fade,
  // completeDialogueReveal returns null (cursor 0 is not < pageLen 0),
  // and turnDialoguePage advances the page/measures line length, leaving cursor at 0.
  const revealVerdict = boot.completeDialogueReveal();
  assert.equal(revealVerdict, null, 'early OK before first tick must not reveal when inherited pageLen is 0');

  const turnVerdict = boot.turnDialoguePage();
  assert.equal(turnVerdict, 'page', 'early OK must turn page / measure first line instead of reveal');

  const state = boot.dialogueRevealState();
  assert.equal(state.typed, 0, 'early OK leaves typed cursor at 0 (does not reveal the text)');
  assert.equal(state.lastKey, 'page', 'verdict is page, not reveal');
});
