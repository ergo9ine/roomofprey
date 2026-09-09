/** S10-R4-03-REVIEW-02: Opening the notebook before a deferred choice first draw must pause STimer and resume from pause bank.
 *
 * Native rules in libroomofprey2.arm32:
 *  - EventMgr_KeyPressed @0x3d438:
 *    An unanswered select accepts CLR without any first-draw guard, calls STimerPause(1)
 *    at 0x3d450, then opens GameMenu at 0x3d464.
 *  - EventMgr_STimerPause @0x3a25c:
 *    Pause banks accum - anchor + now at 0x3a2a8..0x3a2cc; resume stamps only a new anchor at 0x3a298..0x3a2a0.
 *  - EventMgr_Render @0x3fca0 / EventMgr_drawSelect @0x3dc54:
 *    A paused selection is resumed with STimerPause(0) before returning to tickEvent / before drawSTimer @0x3db2c.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createRealRoP2HostContext } from './helpers/rop2-mini-host.js';
import { extractFunction } from './helpers/rop2-host-test-harness.js';
import { createRoP2SelectAdapter } from '../src/ui/rop2/host/select.js';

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

test('S10-R4-03-REVIEW-02: ELF pins EventMgr_KeyPressed CLR STimerPause and EventMgr_drawSelect resume', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // EventMgr_KeyPressed @0x3d450 calls STimerPause(1)
  assert.equal(blTarget(0x3d450), 0x3a25c, '0x3d450: bl EventMgr_STimerPause');
  // EventMgr_drawSelect @0x3dc58 calls STimerPause(0)
  assert.equal(blTarget(0x3dc58), 0x3a25c, '0x3dc58: bl EventMgr_STimerPause');
  // EventMgr_Render @0x3fca4 calls STimerPause(0)
  assert.equal(blTarget(0x3fca4), 0x3a25c, '0x3fca4: bl EventMgr_STimerPause');
});

test('S10-R4-03-REVIEW-02: CLR key before deferred choice first draw pauses STimer and resumes from pause bank on return', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, () => {
  const root = ROOT;
  const src = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
  const maps = readJson(path.join(ASSETS, 'maps.json')).scenes;
  const s = bootSession(maps);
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
      handoff: s.op21HandoffFrame,
      timerPaused: s.select?.timerPaused,
    };
  }

  frame(950, 50);
  const handoff = frame(1000, 50);
  assert.equal(handoff.handoff, true);
  assert.equal(handoff.elapsed, 0);
  assert.equal(handoff.display, 15);
  assert.equal(handoff.confirmed, false);
  assert.equal(handoff.timerPaused, false);

  // Mount production select seam and key adapter
  const seamStart = src.indexOf('// ---- select (op64/65) seam ----');
  const seamEnd = src.indexOf('// ---- acquisition popup seam ----', seamStart);
  const seam = new Function('rop2', 'canvas', 'wall', 'openMenu', `
    const Date = { now: wall };
    const rop2FrameLastSample = 1000;
    const rop2VmFn = (name) => rop2.session[name];
    const openRoP2SelectMenuOverSelect = async () => openMenu();
    ${extractFunction(src, 'rop2FoldSelectTimerWall')}
    return { ${src.slice(seamStart, seamEnd)} };
  `)(h.sandbox.rop2, h.canvas, () => h.sandbox.Date.now(), () => { menuOpen = true; });

  const adapter = createRoP2SelectAdapter({ canvas: h.canvas, session: seam });
  adapter.mount();

  // CLR key arrives at 1010 before first draw (10 ms after handoff at 1000)
  h.setNow(1010);
  assert.equal(adapter.handleKey('CLR'), 'back');
  assert.equal(menuOpen, true, 'menu opened on CLR');
  assert.equal(s.select.timerPaused, true, 'STimer paused on CLR');
  assert.equal(s.select.timerElapsedMs, 10, 'banked 10 ms into elapsed');

  // 60 s notebook dwell: no VM frame reaches select
  const menuFrame = frame(61000, 60000);
  assert.equal(menuFrame.elapsed, 10);
  assert.equal(menuFrame.timerPaused, true);

  // Return from menu at 61010
  menuOpen = false;
  const returned = frame(61010, 50);
  assert.equal(returned.elapsed, 10, 'resumed draw keeps 10 ms from pause bank (not charged 60000 ms dwell)');
  assert.equal(returned.display, 14, '15000 - 10 = 14990 ms floors to 14 s');
  assert.equal(returned.confirmed, false, 'choice stays unanswered');
  assert.equal(returned.timerPaused, false, 'timer unpaused on return');
});

test('S10-R4-03-REVIEW-02: short menu 7 / 9 before deferred choice first draw pauses STimer and resumes from pause bank', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const root = ROOT;
  const src = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
  const maps = readJson(path.join(ASSETS, 'maps.json')).scenes;

  for (const shortKey of ['7', '9']) {
    const s = bootSession(maps);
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
        timerPaused: s.select?.timerPaused,
      };
    }

    frame(950, 50);
    frame(1000, 50); // handoff at 1000

    // Short-menu opener seam
    const shortMenuOpener = new Function('rop2', 'canvas', 'wall', 'openMenu', `
      const Date = { now: wall };
      const rop2FrameLastSample = 1000;
      const rop2VmFn = (name) => rop2.session[name];
      const openRoP2SelectMenuOverSelect = async (tab) => { openMenu(); return 'short-menu-' + tab; };
      const openRoP2NativeMenu = async () => false;
      ${extractFunction(src, 'rop2FoldSelectTimerWall')}
      ${extractFunction(src, 'openRoP2ShortMenu')}
      return openRoP2ShortMenu;
    `)(h.sandbox.rop2, h.canvas, () => h.sandbox.Date.now(), () => { menuOpen = true; });

    h.setNow(1015);
    const result = await shortMenuOpener(shortKey);
    assert.equal(result, `short-menu-${shortKey === '7' ? 1 : 2}`);
    assert.equal(menuOpen, true);
    assert.equal(s.select.timerPaused, true);
    assert.equal(s.select.timerElapsedMs, 15, 'banked 15 ms into elapsed');

    // Return after 60 s dwell
    frame(61000, 60000);
    menuOpen = false;
    const returned = frame(61015, 50);
    assert.equal(returned.elapsed, 15, `key ${shortKey}: keeps 15 ms from pause bank`);
    assert.equal(returned.display, 14);
    assert.equal(returned.confirmed, false);
    assert.equal(returned.timerPaused, false);
  }
});

function bootSession(maps) {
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
