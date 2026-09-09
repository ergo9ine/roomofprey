/** S10-R4-03-REVIEW-01: Deferred choice first draw must not double-charge already elapsed inter-frame time.
 *
 * Native rules in libroomofprey2.arm32:
 *  - EventMgr_STimerOn @0x3a484:
 *    Samples and stores the running anchor at 0x3a4a8..0x3a4b0; the anchor is not moved by a draw.
 *  - EventMgr_drawSTimer @0x3d77c:
 *    0x3d784..0x3d7c4 computes remaining = limit + anchor - bank - currentTime;
 *    0x3d7c8..0x3d7e0 independently computes elapsed = bank - anchor + currentTime on every draw.
 *    0x3d858..0x3d884 floors remaining milliseconds to seconds; displayed zero commits at 0x3d728..0x3d770.
 *  - EventMgr_tickEvent @0x3fa64 / EventMgr_Render @0x3fb64:
 *    Opcode 21 child event dispatch returns 0, skipping draw on the handoff frame.
 *    First admitted draw runs on the next frame; subsequent admitted draws must accrue ordinary
 *    inter-frame time without subtracting the first interval a second time.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createRealRoP2HostContext } from './helpers/rop2-mini-host.js';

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

test('S10-R4-03-REVIEW-01: ELF pins STimerOn anchor and drawSTimer remaining/elapsed calculation', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // EventMgr_STimerOn @0x3a4a8 calls currentTime
  assert.equal(blTarget(0x3a4a8), 0x79b6c, '0x3a4a8: bl currentTime');
  // EventMgr_drawSTimer @0x3d798 calls currentTime (for remaining calculation)
  assert.equal(blTarget(0x3d798), 0x79b6c, '0x3d798: bl currentTime');
  // EventMgr_drawSTimer @0x3d7c8 calls currentTime (for elapsed calculation)
  assert.equal(blTarget(0x3d7c8), 0x79b6c, '0x3d7c8: bl currentTime');
});

test('S10-R4-03-REVIEW-01: deferred choice second admitted draw equals native elapsed and 15001 ms commits displayed-zero timeout', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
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

  // Setup SCR_M_122 F2 -> F5 deferred choice
  boot.enterScene(122);
  s.wait = null;
  s.dialogue = null;
  s.funcQueue = [{ id: 2, pc: op21Pc, instructions: f2 }];
  s.tick(50);
  boot.advanceRoomTick();

  // Frame 1: Opcode 21 handoff at 1000
  const clockSamples = [1000, 1050, 1050, 1100, 1100, 15001, 15001];
  s.setWallClockNow(() => clockSamples.shift());
  s.tick(50);
  boot.advanceRoomTick();
  assert.equal(s.op21HandoffFrame, true, 'must be handoff frame');
  assert.equal(s.select.timerElapsedMs, 0, 'elapsed stays 0 on handoff');
  assert.equal(s.select.displaySeconds, 15, 'initial 15 s shown on handoff');
  assert.equal(s.select.confirmed, false);

  // Frame 2: First admitted draw at 1050 (50 ms elapsed since arm at 1000)
  s.tick(50, null, { frameHeadAt: 1050 });
  boot.advanceRoomTick();
  assert.equal(s.op21HandoffFrame, false);
  assert.equal(s.select.timerElapsedMs, 50, 'first admitted draw elapsed is 50 ms');
  assert.equal(s.select.displaySeconds, 14, '15000 - 50 = 14950 ms floors to 14 s');
  assert.equal(s.select.confirmed, false);

  // Frame 3: Second admitted draw at 1100 (100 ms elapsed since arm at 1000)
  s.tick(50, null, { frameHeadAt: 1100 });
  boot.advanceRoomTick();
  assert.equal(s.select.timerElapsedMs, 100, 'second admitted draw elapsed must be 100 ms (not 50 ms)');
  assert.equal(s.select.displaySeconds, 14, '15000 - 100 = 14900 ms floors to 14 s');
  assert.equal(s.select.confirmed, false);

  // Frame 4: Timeout boundary draw at 15001 (14001 ms elapsed since arm at 1000)
  s.tick(13901, null, { frameHeadAt: 15001 });
  boot.advanceRoomTick();
  assert.equal(s.select.timerElapsedMs, 14001, 'draw at 15001 elapsed must be 14001 ms');
  assert.equal(s.select.displaySeconds, 0, '15000 - 14001 = 999 ms floors to 0 s');
  assert.equal(s.select.confirmed, true, 'draw at 15001 commits displayed-zero timeout');
  assert.ok(s.select.closePhase >= 1, 'choice closePhase started');
});

test('S10-R4-03-REVIEW-01: host rop2GameSlice reproduction of second draw and expiry boundary', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, () => {
  const root = ROOT;
  const src = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
  const maps = readJson(path.join(ASSETS, 'maps.json')).scenes;
  const s = bootSessionForHost(maps);
  let menuOpen = false;
  const h = createRealRoP2HostContext({
    src,
    session: s,
    extraScope: {
      rop2Menu: { isOpen: () => menuOpen },
      rop2AccrueInheritedMenuPlaytime() {},
      rop2GameFrameKeyProcFrame() {},
      rop2PollRoomTimerAfterInput() {},
      rop2ReplayLatchedWorldOk() {},
      rop2WorldOkDue: false,
      ROP2_DRAW_BACK: null,
      rop2MenuScheduledStep() {},
      rop2MenuRenderTailTouch() {},
      rop2MenuAnimPending: false,
      async rop2RepaintScheduled() {},
    },
  });

  function frame(at, delta) {
    h.setNow(at);
    h.sandbox.rop2FrameLastSample = at;
    h.sandbox.rop2GameSlice(delta);
    assert.equal(h.canvas.dataset.rop2HostError, undefined);
    return {
      at,
      elapsed: s.select?.timerElapsedMs,
      display: s.select?.displaySeconds,
      confirmed: s.select?.confirmed,
      precharged: s._selectRenderPrechargedMs,
    };
  }

  frame(950, 50);
  const handoff = frame(1000, 50);
  assert.equal(handoff.elapsed, 0);
  assert.equal(handoff.display, 15);
  assert.equal(handoff.confirmed, false);

  const draw1 = frame(1050, 50);
  assert.equal(draw1.elapsed, 50);
  assert.equal(draw1.display, 14);
  assert.equal(draw1.confirmed, false);
  assert.equal(draw1.precharged, 0);

  const draw2 = frame(1100, 50);
  assert.equal(draw2.elapsed, 100, 'second admitted host draw elapsed must equal native 100 ms');
  assert.equal(draw2.display, 14);
  assert.equal(draw2.confirmed, false);
  assert.equal(draw2.precharged, 0);

  const drawExpiry = frame(15001, 13901);
  assert.equal(drawExpiry.elapsed, 14001, 'host draw at 15001 elapsed must be 14001 ms');
  assert.equal(drawExpiry.display, 0, 'host draw at 15001 display must be 0 s');
  assert.equal(drawExpiry.confirmed, true, 'host draw at 15001 must commit timeout');
});

test('S10-R4-03-REVIEW-01: pump-anchored immediate choice second draw has native elapsed and commits displayed-zero expiry', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, () => {
  const root = ROOT;
  const src = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
  const maps = readJson(path.join(ASSETS, 'maps.json')).scenes;
  const s = new RoP2GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  s.mapId = 2;
  const instructions = s.decodeFunction(maps.find((m) => m.id === 2), 25);
  const pc = instructions.findIndex((i) => i.opcode === 65);
  assert.ok(pc >= 0, 'shipped SCR_M_02 F25 opcode 65 must exist');
  s.funcQueue = [{ id: 25, pc, instructions }];

  let menuOpen = false;
  const h = createRealRoP2HostContext({
    src,
    session: s,
    extraScope: {
      rop2Menu: { isOpen: () => menuOpen },
      rop2AccrueInheritedMenuPlaytime() {},
      rop2GameFrameKeyProcFrame() {},
      rop2PollRoomTimerAfterInput() {},
      rop2ReplayLatchedWorldOk() {},
      rop2WorldOkDue: false,
      ROP2_DRAW_BACK: null,
      rop2MenuScheduledStep() {},
      rop2MenuRenderTailTouch() {},
      rop2MenuAnimPending: false,
      async rop2RepaintScheduled() {},
    },
  });

  function frame(head, delta, samples = null) {
    h.setNow(head);
    h.sandbox.rop2FrameLastSample = head;
    h.sandbox.rop2.frameSampleAt = head;
    const sample = s._sampleWallClockNow.bind(s);
    if (samples) {
      s._sampleWallClockNow = () => {
        if (!samples.length) throw new Error('unexpected clock sample');
        const v = samples.shift();
        h.setNow(v);
        return sample();
      };
    }
    try {
      h.sandbox.rop2GameSlice(delta);
    } finally {
      if (samples) delete s._sampleWallClockNow;
    }
    assert.equal(h.canvas.dataset.rop2HostError, undefined);
    assert.equal(samples?.length ?? 0, 0, 'all samples consumed');
    return {
      head,
      elapsed: s.select?.timerElapsedMs,
      display: s.select?.displaySeconds,
      confirmed: s.select?.confirmed,
      midOffset: s._selectMidFrameOffsetMs,
      precharged: s._selectRenderPrechargedMs,
    };
  }

  // Frame 1: Creation frame with nonzero head-to-arm time (head 1000, arm 1010, draw 1020, 1020)
  const draw1 = frame(1000, 50, [1010, 1020, 1020]);
  assert.equal(draw1.elapsed, 10, 'first draw elapsed is 10 ms (1020 - 1010)');
  assert.equal(draw1.midOffset, 10, 'host mid-frame offset retains 10 ms pre-arm span');
  assert.equal(draw1.precharged, 10, 'creation precharge excludes 10 ms pre-arm span (draw - max(head, arm) = 10 ms)');
  assert.equal(draw1.confirmed, false);

  // Frame 2: Second admitted draw at 1050 (native elapsed 40 ms)
  const draw2 = frame(1050, 50, [1050, 1050]);
  assert.equal(draw2.elapsed, 40, 'second draw must charge exactly now(1050) - arm(1010) = 40 ms');
  assert.equal(draw2.display, 14);
  assert.equal(draw2.confirmed, false);

  // Frame 3: Third admitted draw at 1100 (native elapsed 90 ms)
  const draw3 = frame(1100, 50, [1100, 1100]);
  assert.equal(draw3.elapsed, 90, 'third draw must charge exactly now(1100) - arm(1010) = 90 ms');
  assert.equal(draw3.display, 14);
  assert.equal(draw3.confirmed, false);

  // Frame 4: Expiry draw at 15011 (native elapsed 14001 ms, display 00, timeout commit)
  const drawExpiry = frame(15011, 13911, [15011, 15011]);
  assert.equal(drawExpiry.elapsed, 14001, 'expiry draw must have elapsed 14001 ms');
  assert.equal(drawExpiry.display, 0, 'expiry draw must display 00');
  assert.equal(drawExpiry.confirmed, true, 'expiry draw must commit default choice');
});

function bootSessionForHost(maps) {
  const s = new RoP2GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  s.mapId = 122;
  const instructions = s.decodeFunction(maps.find((m) => m.id === 122), 2);
  s.funcQueue = [{ id: 2, pc: instructions.findIndex((i) => i.opcode === 21), instructions }];
  return s;
}
