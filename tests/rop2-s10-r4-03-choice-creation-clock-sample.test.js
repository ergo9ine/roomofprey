/** S10-R4-03: A newly created timed choice skips its first draw-time clock samples.
 *
 * Native rules in libroomofprey2.arm32:
 *  - EventMgr_setSelect @0x3c690:
 *    0x3c6fc calls EventMgr_STimerOn (@0x3a484); STimerOn samples its anchor at
 *    0x3a4a8 (bl currentTime @0x79b6c) before loading IMG_STIMER at 0x3a4d4.
 *  - EventMgr_Render @0x3fb08:
 *    After tickEvent creates the choice at 0x3fb5c, this same Render still reaches
 *    drawSelect at 0x3fc04 and drawSTimer at 0x3db2c.
 *  - EventMgr_drawSTimer @0x3d484:
 *    0x3d798 and 0x3d7c8 sample the running timer in that first render too (bl currentTime @0x79b6c).
 *    The remaining-time division at 0x3d868..0x3d884 floors seconds.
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

test('S10-R4-03: ELF pins setSelect->STimerOn anchor read and drawSelect->drawSTimer display/expiry reads', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };
  const bTarget = (va) => {
    const insn = u32(va);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // EventMgr_setSelect @0x3c6fc calls STimerOn @0x3a484
  assert.equal(blTarget(0x3c6fc), 0x3a484, '0x3c6fc: bl EventMgr_STimerOn');
  // STimerOn @0x3a4a8 calls currentTime @0x79b6c
  assert.equal(blTarget(0x3a4a8), 0x79b6c, '0x3a4a8: bl currentTime');

  // EventMgr_drawSelect @0x3db2c calls EventMgr_drawSTimer @0x3d484
  assert.equal(blTarget(0x3db2c), 0x3d484, '0x3db2c: bl EventMgr_drawSTimer');

  // EventMgr_drawSTimer @0x3d798 calls currentTime @0x79b6c (display countdown)
  assert.equal(blTarget(0x3d798), 0x79b6c, '0x3d798: bl currentTime');
  // EventMgr_drawSTimer @0x3d7c8 calls currentTime @0x79b6c (expiry compare)
  assert.equal(blTarget(0x3d7c8), 0x79b6c, '0x3d7c8: bl currentTime');

  // EventMgr_tickEvent @0x3fa64 returns 0 after successful op21 child event dispatch
  assert.equal(u32(0x3fa64), 0xe3a00000, '0x3fa64: mov r0, #0');
  // EventMgr_Render @0x3fb5c calls tickEvent and exits to epilogue @0x3fc98 when r0 == 0
  assert.equal(blTarget(0x3fb5c), 0x3fa04, '0x3fb5c: bl EventMgr_tickEvent');
  assert.equal(u32(0x3fb60), 0xe3500000, '0x3fb60: cmp r0, #0');
  assert.equal(bTarget(0x3fb64), 0x3fc98, '0x3fb64: beq #0x3fc98 (Render epilogue)');
});

test('S10-R4-03: timed choice creation frame samples draw-time clock and floors seconds', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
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
  boot.enterScene(2);
  s.wait = null;
  s.dialogue = null;
  const clocks = [1000, 1001, 1002];
  s.setWallClockNow(() => clocks.shift());
  s.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 65, operands: Uint8Array.from([15, 104, 105, 106, 0, 1]), offset: 79 }] }];

  const snap = s.tick(0);
  assert.equal(s.wait, 'select', 'must be waiting for select');
  assert.equal(clocks.length, 0, 'all 3 clock samples (arm at 1000, display at 1001, expiry at 1002) must be read on creation');
  assert.equal(snap.select.displaySeconds, 14, 'remaining time 15000 - (1001 - 1000) = 14999 ms floors to 14 seconds');
  assert.equal(s.select.displaySeconds, 14, 'session select must also show 14 seconds');
  assert.equal(s.select.timerElapsedMs, 2, 'session timerElapsedMs must be 2 ms from expiry sample 1002');
});

test('S10-R4-03: opcode-21 child choice (SCR_M_122 F2->F5) arms STimerOn anchor on handoff but defers drawSTimer to next render', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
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
  const maps = readJson(path.join(ASSETS, 'maps.json'));
  const map122 = maps.scenes.find((m) => m.id === 122);
  const f2 = s.decodeFunction(map122, 2);
  const op21Ins = f2.find((i) => i.opcode === 21);
  assert.ok(op21Ins, 'SCR_M_122 F2 must contain opcode 21');
  const op21Pc = f2.findIndex((i) => i.offset === op21Ins.offset);

  // Case 1: Normal countdown. Handoff arms STimerOn anchor (1 read), next render reads drawSTimer (2 reads).
  boot.enterScene(122);
  s.wait = null;
  s.dialogue = null;
  s.funcQueue = [{ id: 2, pc: op21Pc, instructions: f2 }];
  s.tick(50);
  boot.advanceRoomTick();

  const remaining = [1000, 1002, 1002];
  s.setWallClockNow(() => remaining.shift());
  s.tick(50);
  boot.advanceRoomTick();

  assert.equal(s.op21HandoffFrame, true, 'must be opcode 21 handoff frame');
  assert.equal(remaining.length, 2, 'only 1 clock read (STimerOn anchor at 1000) on handoff frame');
  assert.equal(s.select.timerElapsedMs, 0, 'timerElapsedMs must stay 0 on handoff frame');
  assert.equal(s.select.displaySeconds, 15, 'displaySeconds must stay initial 15 on handoff frame');
  assert.equal(s.select.confirmed, false, 'choice must stay unconfirmed on handoff frame');
  assert.equal(s.select.closePhase, 0, 'closePhase must stay 0 on handoff frame');

  s.tick(50);
  boot.advanceRoomTick();

  assert.equal(s.op21HandoffFrame, false, 'no longer handoff frame');
  assert.equal(remaining.length, 0, 'remaining 2 clock reads consumed on next render');
  assert.equal(s.select.displaySeconds, 14, 'remaining 15000 - (1002 - 1000) = 14998 ms floors to 14 seconds');
  assert.equal(s.select.timerElapsedMs, 2, 'elapsed ms must be 2 from anchor 1000');
  assert.equal(s.select.confirmed, false, 'choice still unconfirmed');

  // Case 2: Wall-clock suspension spanning floor-to-zero boundary (14001 ms).
  // Handoff frame must leave choice unconfirmed; next admitted render commits timeout.
  s.wait = null;
  s.dialogue = null;
  s.select = null;
  s.funcQueue = [];
  boot.enterScene(122);
  s.wait = null;
  s.dialogue = null;
  s.funcQueue = [{ id: 2, pc: op21Pc, instructions: f2 }];
  s.tick(50);
  boot.advanceRoomTick();

  const expiryClocks = [1000, 15001, 15001];
  s.setWallClockNow(() => expiryClocks.shift());
  s.tick(50);
  boot.advanceRoomTick();

  assert.equal(s.op21HandoffFrame, true, 'handoff frame');
  assert.equal(expiryClocks.length, 2, 'only 1 clock read on handoff frame');
  assert.equal(s.select.confirmed, false, 'choice must not confirm timeout on handoff frame');
  assert.equal(s.select.closePhase, 0, 'closePhase must not advance on handoff frame');

  s.tick(50);
  boot.advanceRoomTick();

  assert.equal(s.op21HandoffFrame, false, 'next render');
  assert.equal(expiryClocks.length, 0, 'clock reads consumed on next render');
  assert.equal(s.select.displaySeconds, 0, '15000 - 14001 = 999 ms floors to 0 seconds');
  assert.equal(s.select.confirmed, true, 'timeout confirmed on admitted render');
  assert.ok(s.select.closePhase >= 1, 'close phase started on admitted render');
});
