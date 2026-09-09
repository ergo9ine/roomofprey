/** Pack-2 (RoP2) input parity — round 2, pinned to the guest
 * (.analysis/rop2/native/assets/guest/libroomofprey2.arm32) and the APK host
 * (roomofprey2_64bit_v6.apk classes.dex MainActivity; I6 instruction sites
 * re-derived to v6 in W3, guest sites byte-identical):
 *   I1  key release: only GameFrame_KeyReleased @0x45068 and
 *       MiniGame_KeyReleased @0x64104 exist; every other element installs
 *       MainFrame_NullKey, and touch release is MainFrame_NullPoint.
 *   I2  the shared `_iKeyCode` latch: MiniGame_KeyPressed latches only while
 *       empty, KeyReleased empties it, the intro card keeps a non-gate key
 *       latched (@0x68118 → @0x68094) — replayed against Unicorn-executed
 *       native vectors (tools/rop-audit/rop2-input-latch-cpu.py).
 *   I3  the GameFrame hold: GameFrame_KeyPressed/KeyReleased/KeyProc tail +
 *       Cursor_moveAndCheck step sizes (5/6/9/40 px, 199 ms double press,
 *       500 ms hold) and the held/jump cursor motions — native vectors.
 *   I4  minigame touch: the press stores the point, the NEXT frame's
 *       MiniGame_Process walks it (the real app.js slice via the input audit
 *       harness).
 *   I5  select: SEL+0x1c != 0 swallows every tap/key (no back zone, no row
 *       move); drawSTimer keeps counting under the fade; the expiry frame
 *       draws the open popup; MainFrame[0] counts every frame (0..1001).
 *   I6  keyboard: MainActivity.toWipiKey executed from the dex; the browser
 *       table; menu '1'/'3' leaf tabs and the short keyword '9'.
 *   I7  the in-game menu ROOT has no top-pill zone and no subtitle band
 *       (GameMenu_checkTouchPoint @0x47208 = selectClear + strip only).
 *   I12 the op25 sky ignores '#': a loaded sky at any phase rejects the
 *       movie-skip arm (the KeyPressed head gate @0x3d2d0-0x3d358 returns
 *       at phase <= 2; the '#' arm's own [ev+0x4e0] check @0x3d38c-0x3d398
 *       refuses the [ev+0x17] store at phase 3).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

import {
  ROP2_KEY, ROP2_NOKEY, ROP2_ANDROID_TO_WIPI, rop2NativeKeyForBrowserKey, rop2KeyIntent, rop2BrowserKeyIntent, rop2IsDirectionKey,
} from '../src/ui/rop2/keys.js';
import {
  createRoP2KeyLatch, rop2GameFrameKeyPressed, rop2GameFrameKeyReleased, rop2GameFrameKeyProcTail, rop2GameFrameKeyGate,
  rop2CursorMoveStep, rop2MiniGameKeyPressed, rop2MiniGameKeyReleased, rop2SetTouchPoint, rop2TakeTouchPoint,
  ROP2_GF_DEFERRED_KEYS,
} from '../src/ui/rop2/keylatch.js';
import * as rules from '../src/game/rop2/minigames/index.js';
import { POPUP_VALUE, TIMED_SLOTS } from '../src/game/rop2/minigames/contract.js';
import {
  cursorVisualInitRoP2, cursorSetMotRoP2, cursorVisualPressRoP2, cursorVisualReleaseRoP2, cursorOkMotionBusyRoP2, cursorVisualMoveRoP2,
  cursorVisualAfterRefreshRoP2, hitTestRoP2, resolveWorldTapRoP2, rop2MapViewRect, cursorInitRoP2,
  cursorHandoffRescanRoP2, ROP2_EDGE_NONE, ROP2_EVENT_NONE,
} from '../src/game/rop2/cursor2.js';
import { createRoP2NativeMenu, topTabAt, stripTabAt } from '../src/ui/rop2/menu.js';
import { createRoP2QuickMenu, openRoP2QuickMenu, rop2QuickMenuKey, rop2QuickMenuTap, rop2QuickMenuFrame } from '../src/ui/rop2/quickmenu.js';
import { createRoP2SelectAdapter } from '../src/ui/rop2/host/select.js';
import { createRoP2AcquisitionAdapter } from '../src/ui/rop2/host/acquisition.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { encodeRunSave, decodeRunSave } from '../src/game/rop2/saves.js';
import { setRoP2FrameSliceMs, getRoP2FrameSliceMs, restoreRoP2DefaultFrameSliceMs } from '../src/game/rop2/cadence.js';
import { createRoP2Boot } from '../src/game/rop2/boot.js';
import * as rop2Sky from '../src/game/rop2/sky.js';
import { hitTestRoP2IdleBottom, ROP2_HUD_DESCRIPTOR } from '../src/render/native-hud.js';
import { spriteResourceNames } from '../src/render/rop2/room.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const APK_PATH = path.join(ROOT, 'roomofprey2_64bit_v6.apk');
const VECTORS_PATH = path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-input', 'native-vectors.json');
const VECTORS = fs.existsSync(VECTORS_PATH) ? JSON.parse(fs.readFileSync(VECTORS_PATH, 'utf8')) : null;
const ASSETS2 = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS2, 'maps.json')) && fs.existsSync(path.join(ASSETS2, 'manifest.json'));

/** vaddr → file word (text at offset == vaddr, data PT_LOAD at vaddr-0x1000). */
function word(va) {
  const off = va >= 0x8bc48 ? va - 0x1000 : va;
  return BIN.readUInt32LE(off);
}

/* ------------------------------------------------------------------ I1 --- */

test('I1 guest words: two release handlers, NullKey/NullPoint elsewhere, onHandleEvent type 3', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x2e65c, 0xe3500003, 'onHandleEvent: cmp r0,#3 (key release)'],
    [0x2e668, 0xea00b47b, 'b MainFrame_KeyReleased @0x5b85c'],
    [0x8c484, 0x45068, 'GOT slot GameFrame_SetElementFunc r3 → GameFrame_KeyReleased'],
    [0x8c7b8, 0x64104, 'GOT slot MiniGame_SetElementFunc r3 → MiniGame_KeyReleased'],
    [0x8c0c8, 0x5b888, 'GOT slot every other SetElementFunc r3 → MainFrame_NullKey'],
    [0x5b888, 0xe12fff1e, 'MainFrame_NullKey: bx lr'],
    [0x8c5e4, 0x5b88c, 'GOT slot PointElementAt release → MainFrame_NullPoint'],
    [0x5b88c, 0xe12fff1e, 'MainFrame_NullPoint: bx lr'],
    [0x5be90, 0xe12fff1e, 'MainFrame_setTouchReleaseTime: bx lr'],
    [0x6411c, 0xe5812000, 'MiniGame_KeyReleased: str NOKEY,[_iKeyCode] (unconditional)'],
    [0x640f4, 0x05810000, 'MiniGame_KeyPressed: streq (latch only while NOKEY)'],
    [0x43460, 0xe1520003, 'GameFrame_KeyPressed: cmp _iKeyCode,NOKEY'],
    [0x450a8, 0xe1c300f0, 'GameFrame_KeyReleased: strd 0 → _lMouseCTime'],
    [0x450cc, 0xe5823000, 'GameFrame_KeyReleased: str NOKEY'],
  ];
  for (const [addr, w, why] of pins) assert.equal(word(addr), w, `${addr.toString(16)}: ${why}`);
});

/* ------------------------------------------------------------------ I2 --- */

test('I2 guest words: the intro card returns with the key still latched', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(word(0x68118), 0xe3700010, 'cmn r0,#0x10 (CLR?)');
  assert.equal(word(0x6811c), 0x1affffdc, 'bne #0x68094');
  assert.equal(word(0x68094), 0xe8bd8070, '@0x68094 pop — no `str NOKEY`');
  assert.equal(word(0x68090), 0xe5823000, '@0x68090 the common clear (skipped by the branch)');
});

const toMiniPopup = (p) => POPUP_VALUE[p];
function miniState(slot, popup) {
  const st = rules.createMiniGame(slot, { answer: slot === 2 || slot === 3 ? [9, 6, 1] : [1, 2, 3, 4], rng: (lo) => lo, nowMs: 0 });
  if (popup === 1) st.popup = rules.POPUP.SUCCESS;
  if (popup === 2) st.popup = rules.POPUP.FAILURE;
  return st;
}

test('I2 native vectors: MiniGame press/release/KeyProc over every slot and popup', (t) => {
  if (!VECTORS) return t.skip('native vectors not generated');
  assert.equal(VECTORS.nokey, ROP2_NOKEY);
  let checked = 0;
  for (const c of VECTORS.minigame) {
    const latch = createRoP2KeyLatch();
    let st = miniState(c.slot, c.popup);
    for (const [ev, expected] of c.events) {
      const [code, popup, calls] = expected;
      const got = [];
      if (ev[0] === 'press') rop2MiniGameKeyPressed(latch, ev[1]);
      else if (ev[0] === 'release') rop2MiniGameKeyReleased(latch);
      else if (latch.code !== ROP2_NOKEY) {
        const key = latch.code;
        const keep = !rules.miniKeyProcClearsLatch(st, key);
        const before = st.popup;
        const res = rules.stepMiniGame(st, key);
        st = res.state;
        if (before === rules.POPUP.INTRO && st.popup === rules.POPUP.PLAY) {
          if (TIMED_SLOTS.includes(c.slot)) got.push(['timerPause', 0]);
          got.push(['setPop', -1]);
        }
        if (res.done) got.push(['exit', res.success ? 1 : 0]);
        if (!keep) latch.code = ROP2_NOKEY;
      }
      const at = `slot ${c.slot} popup ${c.popup} ${JSON.stringify(ev)}`;
      assert.equal(latch.code, code, `${at}: _iKeyCode`);
      assert.equal(toMiniPopup(st.popup), popup, `${at}: popup`);
      assert.deepEqual(got, calls, `${at}: calls`);
      checked += 1;
    }
  }
  assert.ok(checked > 1000, `checked ${checked}`);
});

/* ------------------------------------------------------------------ I3 --- */

test('I3 guest words: KeyProc keeps a held direction, moveAndCheck step table, double-press window', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x44f14, 0xcaffff9a, 'tail: _lMouseCTime hi > 0 → return (key stays latched)'],
    [0x44f24, 0x1affff96, 'tail: lo != 0 → return (key stays latched)'],
    [0x31e04, 0xe3a00028, 'double press: 40 px jump'],
    [0x31d1c, 0xe3a00005, '_lMouseCTime 0: 5 px'],
    [0x32040, 0xe3a00006, 'held <= 500 ms: 6 px'],
    [0x31f98, 0xe3a00009, 'held > 500 ms: 9 px'],
    [0x31fb8, 0xe3500f7d, 'cmp elapsed,#500'],
    [0x43524, 0xe35a00c7, 'KeyPressed: cmp elapsed,#199 (double press)'],
    [0x320f8, 0xe3a01002, 'UP held arm: setCursorMot(100,2,r2)'],
    [0x31eb4, 0xe5d72000, 'ldrb r2,[_isFastMotionSet] — the r2 (0) the UP arm passes as dir'],
    [0x3214c, 0xe3a02001, 'DOWN held arm: mov r2,#1 (explicit dir)'],
  ];
  for (const [addr, w, why] of pins) assert.equal(word(addr), w, `${addr.toString(16)}: ${why}`);
});

test('I3 native vectors: GameFrame press/release/KeyProc + Cursor_moveAndCheck, frame by frame', (t) => {
  if (!VECTORS) return t.skip('native vectors not generated');
  const F = VECTORS.gameframeFields;
  const idx = (name) => F.indexOf(name);
  let checked = 0;
  let moves = 0;
  for (const c of VECTORS.gameframe) {
    const latch = createRoP2KeyLatch();
    let vis = cursorVisualInitRoP2();
    let lastDir = 0;
    let now = c.clockBase;
    for (const [ev, e] of c.events) {
      const calls = [];
      if (ev[0] === 'press') rop2GameFrameKeyPressed(latch, ev[1], now);
      else if (ev[0] === 'release') {
        rop2GameFrameKeyReleased(latch);
        vis = cursorVisualReleaseRoP2(vis);
      } else if (ev[0] === 'advance') now += ev[1];
      else if (ev[0] === 'anim-end') vis = { ...vis, motion: 0 };
      else if (rop2GameFrameKeyGate(latch)) {
        const code = latch.code;
        if (rop2IsDirectionKey(code)) {
          const dir = code === -1 || code === 0x32 ? 0 : code === -2 || code === 0x38 ? 1 : code === -3 || code === 0x34 ? 2 : 3;
          const step = rop2CursorMoveStep(latch, dir, now, { okAnimating: cursorOkMotionBusyRoP2(vis) });
          if (!step.blocked) {
            vis = cursorVisualMoveRoP2(vis); // @0x31cd0: a latch whose motion ended is dropped
            if (step.motion && step.motion.act === 2) vis = cursorSetMotRoP2(vis, 100, step.motion.act, step.motion.dir);
            calls.push([dir < 2 ? 'moveY' : 'moveX', step.delta]);
            if (step.motion && step.motion.act === 3) vis = cursorSetMotRoP2(vis, 100, step.motion.act, step.motion.dir);
            lastDir = dir;
            moves += 1;
          }
        } else if (code === -5) {
          // Cursor_pressOkKey @0x30c2c: checkObject + setCursorMot(100,1,0) + [+0x21] := 1 unless latched
          if (!vis.okLatch) calls.push(['checkObject']);
          vis = cursorVisualPressRoP2(vis);
        }
        rop2GameFrameKeyProcTail(latch);
      }
      const okPending = vis.okLatch | 0;
      const at = `${JSON.stringify(ev)} @ event ${checked}`;
      assert.equal(latch.code, e[idx('code')], `${at}: _iKeyCode`);
      assert.equal(latch.ctime, e[idx('ctime')], `${at}: _lMouseCTime`);
      assert.equal(latch.beforeTime, e[idx('before')], `${at}: _lBeforClickTime`);
      assert.equal(latch.bKey, e[idx('bKey')], `${at}: _iBKeyCode`);
      assert.equal(latch.doubleClick ? 1 : 0, e[idx('dbl')], `${at}: _isDoubleClick`);
      assert.equal(latch.fastMotion ? 1 : 0, e[idx('fast')], `${at}: _isFastMotionSet`);
      assert.equal(vis.type, e[idx('type')], `${at}: cursor type`);
      assert.equal(vis.motion, e[idx('motion')], `${at}: cursor motion`);
      assert.equal(vis.dir & 0xff, e[idx('dir')], `${at}: cursor dir`);
      assert.equal(vis.savedMotion, e[idx('saved')], `${at}: saved motion`);
      assert.equal(lastDir, e[idx('lastDir')], `${at}: [+0x1b]`);
      assert.equal(okPending, e[idx('okPending')], `${at}: [+0x21]`);
      assert.deepEqual(calls, e[idx('calls')], `${at}: calls`);
      checked += 1;
    }
  }
  assert.ok(checked > 3000 && moves > 300, `checked ${checked} events, ${moves} moves`);
});

test('I3 hold model: a press held past 500 ms speeds up, a quick second press jumps, release stops', () => {
  const latch = createRoP2KeyLatch();
  const t0 = 1_000_000;
  assert.equal(rop2GameFrameKeyPressed(latch, ROP2_KEY.RIGHT, t0), true);
  assert.equal(rop2GameFrameKeyPressed(latch, ROP2_KEY.OK, t0 + 10), false, 'the held key refuses every later press');
  assert.equal(rop2CursorMoveStep(latch, 3, t0 + 50).delta, 6);
  assert.equal(rop2GameFrameKeyProcTail(latch), 'held');
  const fast = rop2CursorMoveStep(latch, 3, t0 + 550);
  assert.deepEqual([fast.delta, fast.motion], [9, { act: 2, dir: 3 }], 'first fast frame sets the held motion');
  assert.equal(rop2CursorMoveStep(latch, 3, t0 + 600).motion, null, 'only once');
  rop2GameFrameKeyReleased(latch);
  assert.equal(latch.code, ROP2_NOKEY);
  assert.equal(rop2GameFrameKeyProcTail(latch), 'cleared');
  rop2GameFrameKeyPressed(latch, ROP2_KEY.RIGHT, t0 + 700);
  rop2GameFrameKeyReleased(latch);
  rop2GameFrameKeyPressed(latch, ROP2_KEY.RIGHT, t0 + 700 + 199);
  const jump = rop2CursorMoveStep(latch, 3, t0 + 900);
  assert.deepEqual([jump.delta, jump.motion], [40, { act: 3, dir: 3 }], 'same key within 199 ms: the 40 px jump');
  const upHeld = createRoP2KeyLatch();
  rop2GameFrameKeyPressed(upHeld, ROP2_KEY.UP, 0x1234_5678_9a);
  assert.deepEqual(rop2CursorMoveStep(upHeld, 0, 0x1234_5678_9a + 501).motion, { act: 2, dir: 0 },
    'the UP held arm passes the just-tested _isFastMotionSet byte (0) as its dir (@0x31eb4 → @0x320f4)');
  const blocked = rop2CursorMoveStep(createRoP2KeyLatch(), 1, 0, { okAnimating: true });
  assert.equal(blocked.blocked, true, '@0x31cc8: an OK press still animating blocks the move');
  assert.equal(rop2GameFrameKeyGate({ code: -1 }, { cameraState: 1 }), false, 'camera move: the key waits latched');
  assert.equal(rop2GameFrameKeyGate({ code: -1 }, { titleBannerStep: 3 }), false, 'banner: the key waits latched');
});

test('I3 visual release: held motion → standby, a saved held motion forgotten', () => {
  const held = cursorSetMotRoP2(cursorVisualInitRoP2(), 100, 2, 3);
  assert.deepEqual([cursorVisualReleaseRoP2(held).motion, cursorVisualReleaseRoP2(held).dir], [0, 0]);
  const saved = { ...cursorVisualInitRoP2(), savedMotion: 2 };
  assert.equal(cursorVisualReleaseRoP2(saved).savedMotion, 0, 'defMotBefCursor @0x302fc stores 0 (not 100)');
  const jump = cursorSetMotRoP2(cursorVisualInitRoP2(), 100, 3, 1);
  assert.equal(cursorVisualReleaseRoP2(jump), jump, 'a jump (motion 3) is left to its own animation');
});

/* ------------------------------------------------------------------ I4 --- */

test('I4 guest words: the minigame frame walks the stored touch before KeyProc', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(word(0x68654), 0xebffffea, 'MiniGame_Render: bl MiniGame_Process');
  assert.equal(word(0x68614), 0xebffef73, 'MiniGame_Process: bl MiniGame_checkTouchPoint (isTouchState)');
  assert.equal(word(0x5be6c), 0xc12fff1e, 'MainFrame_setTouchPoint: bxgt lr — a pending x > 0 drops the press');
  const latch = createRoP2KeyLatch();
  assert.equal(rop2SetTouchPoint(latch, 30, 40), true);
  assert.equal(rop2SetTouchPoint(latch, 50, 60), false, 'second press before the frame is dropped');
  assert.deepEqual(rop2TakeTouchPoint(latch), { x: 30, y: 40 });
  assert.equal(rop2TakeTouchPoint(latch), null);
  assert.equal(rop2SetTouchPoint(latch, 0, 9), true);
  assert.equal(rop2SetTouchPoint(latch, 7, 9), true, 'a pending x == 0 is overwritten (`cmp #0; bxgt`)');
});

async function appHarness() {
  const { extractInputHost, inputHostHarness } = await import('../tools/rop-audit/rop2-input-fast-audit.mjs');
  const host = extractInputHost(fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8'));
  return inputHostHarness(host, rules);
}

test('I4 the real app.js host: a tap walks on the NEXT frame, against that frame\'s state', async () => {
  const h = await appHarness();
  const digi = () => rules.stepMiniGame(rules.createMiniGame(2, { nowMs: 0 }), rules.KEY.OK).state;
  h.reset(digi());
  h.pointerNow(96, 187); await h.flush();
  assert.equal(h.walks.length, 0, 'the press only stores the point (MainFrame_setTouchPoint)');
  assert.deepEqual(h.state().digits, [-1, -1, -1]);
  h.frame();
  assert.equal(h.walks.length, 1, 'MiniGame_Process walked it');
  assert.deepEqual(h.delivered.map((d) => d.key), [49]);
  assert.deepEqual(h.state().digits, [1, -1, -1], 'and KeyProc ran in the same frame');
  // A tap on the intro card is -5 at the frame (0x64550) and closes it there.
  h.reset(rules.createMiniGame(2, { nowMs: 0 }));
  h.pointerNow(5, 5); await h.flush();
  assert.equal(h.state().popup, rules.POPUP.INTRO);
  h.frame();
  assert.equal(h.state().popup, rules.POPUP.PLAY);
});

test('I2 the real app.js host: a non-gate key on the intro card blocks every key until released', async () => {
  const h = await appHarness();
  h.reset(rules.createMiniGame(2, { nowMs: 0 }));
  h.key('9'); h.frame();
  assert.equal(h.state().popup, rules.POPUP.INTRO, 'a digit does not close the intro');
  assert.equal(h.latch.code, 0x39, '@0x68118 → @0x68094: still latched');
  h.key('5'); h.frame();
  assert.equal(h.state().popup, rules.POPUP.INTRO, "'5' is refused by MiniGame_KeyPressed while '9' stands");
  h.pointerNow(5, 5); await h.flush(); h.frame();
  assert.equal(h.state().popup, rules.POPUP.INTRO, 'so is the touch-posted -5');
  h.keyUp();
  assert.equal(h.latch.code, ROP2_NOKEY, 'MiniGame_KeyReleased empties the latch');
  h.key('5'); h.frame();
  assert.equal(h.state().popup, rules.POPUP.PLAY);
  // In play the digit is spent by KeyProc; a release between keydown and the
  // frame loses the key (the release lands first).
  h.key('4'); h.keyUp(); h.frame();
  assert.deepEqual(h.state().digits, [-1, -1, -1]);
});

/* ------------------------------------------------------------------ I5 --- */

test('I5 guest words: fade swallows input, drawSTimer runs under the fade, MainFrame wraps after 1001', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x39b24, 0xe593301c, 'EventMgr_checkTouchPoint: ldr [sel,#0x1c]'],
    [0x39b2c, 0x0a000001, 'beq → selectClear/checkTouchSelect only while 0 (else initTouchPoint)'],
    [0x3da88, 0xe1d331f8, 'drawSelect: ldrsh [sel,#0x18] (timed?)'],
    [0x3da90, 0xda000026, 'ble → skip the timer block — no +0x1c test'],
    [0x3db2c, 0xebfffe54, 'bl EventMgr_drawSTimer'],
    [0x3d734, 0xe594301c, 'drawSTimer: ldr [sel,#0x1c]'],
    [0x3d73c, 0x1a00000c, 'bne → no expiry commit once answered'],
    [0x5bfac, 0xe3530ffa, 'MainFrame_Process: cmp old,#1000'],
    [0x5bfbc, 0xda000002, 'ble → keep old+1'],
    [0x5bfc8, 0xe5803000, 'else str #0'],
  ];
  for (const [addr, w, why] of pins) assert.equal(word(addr), w, `${addr.toString(16)}: ${why}`);
});

function bare() {
  return new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP2_PACK, clearCount: 0 });
}
function openSelect(s, timer = 0) {
  s.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 64, operands: Uint8Array.from([timer, 0, 1, 2, 3, 40, 41, 42]), offset: 0 }] }];
  s.pump();
  assert.equal(s.wait, 'select');
}

test('I5 drawSTimer keeps counting under the close fade; the answered select never commits again', () => {
  const s = bare();
  openSelect(s, 15);
  s.onSelectCommitKey = () => {};
  for (let i = 0; i < 40; i += 1) s.tick(50); // 2000 ms of countdown
  const before = s.select.timerElapsedMs;
  s.beginSelectConfirm(1, s.select.id);
  const seconds = [];
  let results = 0;
  for (let i = 0; i < 20 && s.wait === 'select'; i += 1) {
    s.tick(50);
    if (s.wait === 'select') seconds.push(s.select.timerElapsedMs);
    results = s.effects.filter((e) => e.type === 'selectResult').length;
  }
  assert.ok(seconds.length > 6 && seconds.every((v, i) => v === before + 50 * (i + 1)), `the digits count on: ${seconds}`);
  assert.equal(results, 1, 'one answer only');
  assert.equal(s.effects.filter((e) => e.type === 'selectTimeout').length, 0);
});

test('I5 the expiry frame paints the OPEN popup; the next frame the fade', () => {
  const s = bare();
  openSelect(s, 15);
  s.onSelectCommitKey = () => { s.gameFrameCount = 0; };
  let verdict = null;
  for (let i = 0; i < 400 && verdict === null; i += 1) {
    s.tick(50);
    if (s.select?.timeoutFrame) verdict = 'timeout';
  }
  assert.equal(verdict, 'timeout');
  const snap = s.snapshot();
  assert.equal(snap.select.closePhase, 2, 'the same-frame tail step is spent (1 → 2 on an even word)');
  assert.equal(snap.select.paintPhase, 0, 'but this frame drew the head\'s phase-0 colours (@0x3dc38)');
  s.tick(50);
  assert.equal(s.snapshot().select.paintPhase, s.select.closePhase, 'the next frame draws the fade');
  assert.equal(s.select.timeoutFrame, false);
});

test('I5 MainFrame[0] counts every frame — the fade parity follows the frames before the select', () => {
  const s = bare();
  s.gameFrameCount = 1000;
  assert.equal(s.stepMainFrame(), 1001);
  assert.equal(s.stepMainFrame(), 0, 'old word 1001 > 1000 → 0');
  // Two idle frames after an initTextBox (word 0), then the select opens;
  // the OK lands on a body box that does NOT close (no reset): the fade's
  // first tail test reads the word as it stands.
  const run = (idleFrames) => {
    const t = bare();
    t.gameFrameCount = 0;
    for (let i = 0; i < idleFrames; i += 1) t.tick(50);
    openSelect(t);
    t.onSelectCommitKey = () => {};
    t.tick(50);
    t.beginSelectConfirm(0, t.select.id);
    const seen = [];
    for (let f = 0; f < 20 && t.wait === 'select'; f += 1) { t.tick(50); seen.push(t.wait === 'select' ? t.select.closePhase : 'closed'); }
    return seen;
  };
  // idle 2 → select frame word 3 (odd): commit; frame 4 (even) draws 1 then steps → 2 at frame 5.
  assert.deepEqual(run(2), [1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 'closed']);
  assert.deepEqual(run(1), [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 'closed']);
});

test('I5 adapter: an answered select swallows the back zone, the rows and every key', () => {
  let backs = 0;
  let moves = 0;
  const sel = { options: [{ labelText: 'a' }, { labelText: 'b' }, { labelText: 'c' }], selected: 0, closePhase: 0, id: 'x', opcode: 64 };
  const ctx = {
    canvas: { width: 240, height: 400 },
    session: {
      selectState: () => sel, selectBack: () => { backs += 1; }, selectMove: () => { moves += 1; },
      selectShift: () => { moves += 1; }, selectConfirm: () => { moves += 1; },
    },
    publish: () => {},
  };
  const a = createRoP2SelectAdapter(ctx);
  a.mount();
  assert.equal(a.handlePointer(235, 395), 'back', 'open: the back zone opens the menu');
  sel.closePhase = 3;
  assert.equal(a.handlePointer(235, 395), 'answered', '@0x39b24: no back zone during the fade');
  const g = a.geometry();
  assert.equal(a.handlePointer(g.rows[1].x + 4, g.rows[1].y + 4), 'answered', 'no row move either');
  for (const k of ['up', 'down', 'OK', 'CLR']) assert.equal(a.handleKey(k), 'answered', k);
  assert.equal(a.dismiss(), false);
  assert.deepEqual([backs, moves], [1, 0]);
  sel.paintPhase = 0;
  assert.equal(a.plan().closePhase, 0, 'the plan draws the frame\'s paintPhase');
});

test('I5 native vectors: EventMgr_checkTouchPoint over every close-fade word — only +0x1c == 0 answers a tap', (t) => {
  if (!VECTORS?.selectTouch) return t.skip('native vectors not generated');
  let calls = null;
  const sel = { options: [{ labelText: 'a' }, { labelText: 'b' }, { labelText: 'c' }], selected: 0, closePhase: 0, id: 'x', opcode: 64 };
  const ctx = {
    canvas: { width: 240, height: 400 },
    session: {
      selectState: () => sel, selectBack: () => calls.push('back'), selectMove: () => calls.push('move'),
      selectShift: () => calls.push('shift'), selectConfirm: () => calls.push('confirm'),
    },
    publish: () => {},
  };
  const a = createRoP2SelectAdapter(ctx);
  a.mount();
  const g = a.geometry();
  const point = { current: [g.rows[0].x + 4, g.rows[0].y + 4], other: [g.rows[1].x + 4, g.rows[1].y + 4], back: [235, 395] };
  assert.equal(VECTORS.selectTouch.length, 27);
  for (const v of VECTORS.selectTouch) {
    calls = [];
    sel.closePhase = v.phase;
    sel.selected = 0;
    const verdict = a.handlePointer(...point[v.tap]);
    const native = v.posted.includes(-5) ? 'confirm' : v.posted.includes(-16) ? 'back' : v.row !== 0 ? 'move' : 'answered';
    assert.equal(verdict, native, `+0x1c ${v.phase} ${v.tap}: native row ${v.row} posted ${JSON.stringify(v.posted)}`);
    assert.equal(v.cleared, true, 'the point is consumed either way (initTouchPoint)');
    assert.deepEqual(calls, native === 'answered' ? [] : [native]);
  }
});

async function bootAtOpeningSelect() {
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
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  for (let n = 0; n < 5000 && s.wait !== 'select'; n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.wait, 'select');
  return boot;
}

test('I5 the expiry frame still shows the question box; it is gone the frame after', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const boot = await bootAtOpeningSelect();
  const s = boot.session;
  boot.tickDialogueReveal();
  for (let i = 0; i < 40 && !boot.dialogueRevealState().complete; i += 1) boot.tickDialogueReveal();
  // Force a countdown on the opening select at its last second.
  s.select.timerTotalSec = 15;
  s.select.timerElapsedMs = 13990;
  s.tick(50);
  assert.equal(s.select.timeoutFrame, true, 'drawSTimer committed this frame');
  boot.tickDialogueReveal();
  const onExpiry = boot.paintDialogue(s.dialogue.rawText);
  assert.ok(onExpiry.drawn > 0 && onExpiry.flag === true, `the expiry frame drew the box (drawText @0x3fbec precedes drawSelect): ${JSON.stringify([onExpiry.drawn, onExpiry.flag])}`);
  s.tick(50);
  boot.tickDialogueReveal();
  const after = boot.paintDialogue(s.dialogue.rawText);
  assert.equal(after.drawn, 0, 'initTextBox took the talk state: nothing from the next frame on');
});

/* ------------------------------------------------------------------ I6 --- */

function readApkMember(apk, name) {
  let end = -1;
  for (let p = apk.length - 22; p >= Math.max(0, apk.length - 65557); p -= 1) {
    if (apk.readUInt32LE(p) === 0x06054b50) { end = p; break; }
  }
  assert.ok(end >= 0, 'zip end record');
  const count = apk.readUInt16LE(end + 10);
  let p = apk.readUInt32LE(end + 16);
  for (let i = 0; i < count; i += 1) {
    assert.equal(apk.readUInt32LE(p), 0x02014b50);
    const n = apk.readUInt16LE(p + 28); const extra = apk.readUInt16LE(p + 30); const comment = apk.readUInt16LE(p + 32);
    if (apk.subarray(p + 46, p + 46 + n).toString('utf8') === name) {
      const method = apk.readUInt16LE(p + 10); const size = apk.readUInt32LE(p + 20); const local = apk.readUInt32LE(p + 42);
      const begin = local + 30 + apk.readUInt16LE(local + 26) + apk.readUInt16LE(local + 28);
      const packed = apk.subarray(begin, begin + size);
      return method === 8 ? zlib.inflateRawSync(packed) : Buffer.from(packed);
    }
    p += 46 + n + extra + comment;
  }
  throw new Error(`${name} not in the APK`);
}

/** Execute the MainActivity.toWipiKey Dalvik body (v6 code_off 0x3d634, mid 249;
 *  body byte-identical to v4 code_off 0x3cef8, mid 223) for one Android
 *  keycode — the five opcodes it uses: const/4, const/16, if-eq,
 *  packed-switch, return. */
function toWipiKey(dex, keycode) {
  const code = 0x3d634;
  const n = dex.readUInt32LE(code + 12);
  const u = (i) => dex.readUInt16LE(code + 16 + i * 2);
  const s16 = (v) => (v >= 0x8000 ? v - 0x10000 : v);
  const regs = [0, keycode];
  let pc = 0;
  for (let steps = 0; steps < 64; steps += 1) {
    assert.ok(pc < n, 'pc in the method');
    const w = u(pc); const op = w & 0xff;
    if (op === 0x12) { const b = w >> 12; regs[(w >> 8) & 0xf] = b >= 8 ? b - 16 : b; pc += 1; }
    else if (op === 0x13) { regs[w >> 8] = s16(u(pc + 1)); pc += 2; }
    else if (op === 0x32) { pc = regs[(w >> 8) & 0xf] === regs[w >> 12] ? pc + s16(u(pc + 1)) : pc + 2; }
    else if (op === 0x2b) {
      const off = u(pc + 1) | (u(pc + 2) << 16);
      const p = pc + off;
      assert.equal(u(p), 0x0100, 'packed-switch payload');
      const size = u(p + 1); const first = u(p + 2) | (u(p + 3) << 16);
      const i = regs[w >> 8] - first;
      pc = i >= 0 && i < size ? pc + (u(p + 4 + 2 * i) | (u(p + 5 + 2 * i) << 16)) : pc + 3;
    } else if (op === 0x0f) return regs[w >> 8];
    else throw new Error(`unexpected dalvik op ${op.toString(16)} at ${pc}`);
  }
  throw new Error('toWipiKey did not return');
}

test('I6 MainActivity.toWipiKey executed from classes.dex == the documented key table', { skip: !fs.existsSync(APK_PATH) && 'APK not present' }, () => {
  const dex = readApkMember(fs.readFileSync(APK_PATH), 'classes.dex');
  const table = new Map(ROP2_ANDROID_TO_WIPI.map(([k, v]) => [k, v]));
  for (let keycode = 0; keycode < 300; keycode += 1) {
    assert.equal(toWipiKey(dex, keycode), table.get(keycode) ?? 0, `KEYCODE ${keycode}`);
  }
  // dispatchKeyEvent (v6 code_off 0x3d574, mid 222; v4 was 0x3ce2c, mid 195):
  // ACTION_DOWN → type 2, else 3. The const/4 sites are unchanged; the v6 tail
  // delivers via the queueKey nestmate instead of the v4 lambda (W5 context).
  const d = (i) => dex.readUInt16LE(0x3d574 + 16 + i * 2);
  assert.equal(d(0x26), 0x2112, 'const/4 v1,#2 (key press)');
  assert.equal(d(0x28), 0x3112, 'const/4 v1,#3 (key release)');
});

test('I6 browser map: arrows/Enter/Escape/digits/*/# only; numpad swaps 2 and 8 for directions', () => {
  const k = (key, numpad) => rop2NativeKeyForBrowserKey(key, { numpad });
  assert.deepEqual(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape', 'Backspace', '*', '#'].map((x) => k(x)),
    [-1, -2, -3, -4, -5, -16, -16, 0x2a, 0x23]);
  assert.deepEqual('0123456789'.split('').map((x) => k(x)), [0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39]);
  assert.deepEqual(['8', '2'].map((x) => k(x, true)), [0x32, 0x38]);
  for (const other of [' ', 'a', 'Tab', 'Shift', 'F5', 'Delete']) assert.equal(k(other), null, `${other} is not a phone key`);
  assert.deepEqual(['8', '2', '4', '6', '5', 'Enter', 'Escape', '1', '3', '7', '9', '0', '*', '#'].map(rop2BrowserKeyIntent),
    ['up', 'down', 'left', 'right', 'OK', 'OK', 'CLR', '1', '3', '7', '9', '0', '*', '#']);
  assert.equal(rop2KeyIntent(ROP2_KEY.NUM2), 'up', "the phone's own '2' is UP (MenuFrame_keyUpDown @0x616ec)");
  for (const c of [-1, -2, -3, -4, 0x32, 0x34, 0x36, 0x38]) assert.equal(rop2IsDirectionKey(c), true);
  for (const c of [-5, 0x35, -16, 0x31, 0x2a]) assert.equal(rop2IsDirectionKey(c), false);
});

function content() {
  const keywords = [];
  for (let id = 0; id < 10; id += 1) keywords.push({ id, category: 0, subject: `kw${id}`, roomIdx: 3 });
  return {
    keywords,
    keywordById: new Map(keywords.map((kw) => [kw.id, kw])),
    roomTitleByMap: new Map([[3, { name: 'room3' }]]),
    textBanks: { 't/T_GM': { entries: Array.from({ length: 41 }, (_, i) => `gm${i}`) }, 't/T_MAINM': { entries: [] } },
  };
}
function menuAt(tab, opts = {}) {
  const c = content();
  const menu = createRoP2NativeMenu({
    getContent: () => c, getRoster: () => [0, 1], getSnapshot: () => ({ inventory: [] }),
    isKeywordEnabled: () => true,
  });
  menu.open(tab, opts);
  menu.syncExternal({ inGame: true, kwAccess: [2, 2, 2, 2] });
  return menu;
}

test('I6 guest words: the leaf tab keys and the short keyword close', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(word(0x477cc), 0xe3540031, "GameMenu_LeftRight: '1' → -3");
  assert.equal(word(0x477d8), 0xe3540033, "GameMenu_LeftRight: '3' → -4");
  assert.equal(word(0x5ab3c), 0xeaffbb7f, "KeywordMenu_KeyPressedInTab '9' → b GameMenu_Close");
  assert.equal(word(0x3d378), 0xe3550023, "EventMgr_KeyPressed: cmp key,#'#'");
  assert.equal(word(0x3d398), 0x05c63017, 'strbeq #1,[em,#0x17] — the movie skip');
  assert.equal(word(0x44ee0), 0x0a000058, 'GameFrame_KeyProc -16 → @0x45048');
  assert.equal(word(0x4504c), 0xeb0013e8, 'bl GameMenu_OnMsgOpen(-1)');
});

test("I6 menu keys: '1'/'3' change the installed leaf, not on the root; '9' closes a short keyword strip", () => {
  const root = menuAt(-1);
  assert.equal(root.key('1').verdict, 'consume', 'GameMenu_KeyPressed has no row for 0x31');
  assert.equal(root.state.overview, true);
  const item = menuAt(0);
  assert.deepEqual([item.key('1').verdict, item.state.installed], ['tab-key', 5], 'item → wraps to sys');
  assert.deepEqual([item.key('3').verdict, item.state.installed], ['tab-key', 0]);
  const charQuick = menuAt(1, { quick: true });
  assert.equal(charQuick.key('3').verdict, 'consume', 'CharMenu @0x2fc8c: not while _isQuickIn');
  const kwQuick = menuAt(2, { quick: true });
  kwQuick.state.kwTab = 0;
  assert.equal(kwQuick.key('3').verdict, 'tab-key', 'the keyword GRID tests _bInGame alone (@0x5ad84)');
  const kwStrip = menuAt(2, { quick: true });
  kwStrip.state.kwTab = 1;
  assert.equal(kwStrip.key('1').verdict, 'consume', 'the strip also tests _isQuickIn (@0x5ab08)');
  assert.equal(kwStrip.key('9').verdict, 'short-close');
  assert.equal(kwStrip.isOpen(), false);
  const kwFull = menuAt(2);
  kwFull.state.kwTab = 1;
  assert.equal(kwFull.key('9').verdict, 'consume', "'9' in a notebook opened from the menu: no effect");
  assert.equal(kwFull.isOpen(), true);
  const charFull = menuAt(1);
  assert.equal(charFull.key('7').verdict, 'consume', "'7' in the menu's char leaf: no effect (@0x2fcb8)");
  assert.equal(charFull.isOpen(), true);
  const overSelect = menuAt(1, { selectPopup: true });
  overSelect.selectTab(1);
  assert.deepEqual([overSelect.key('3').verdict, overSelect.state.installed], ['tab-key', 2], 'over a select: 1 <-> 2 toggle');
  assert.equal(overSelect.key('1').tab, 1);
});

test('I6 acquisition popup keys: OK and # close it, CLR and the arrows are consumed', () => {
  let dismissed = 0;
  const ctx = { session: { popupState: () => ({ type: 2, keywordId: 7 }), popupDismiss: () => { dismissed += 1; } }, publish: () => {} };
  const a = createRoP2AcquisitionAdapter(ctx);
  a.mount();
  for (const k of ['CLR', 'up', 'down', 'left', 'right']) assert.equal(a.handleKey(k), 'consume', k);
  assert.equal(dismissed, 0);
  assert.equal(a.handleKey('OK'), 'dismiss');
  assert.equal(a.handleKey('#'), 'dismiss');
  assert.equal(dismissed, 2);
});

/* ------------------------------------------------------------------ I7 --- */

test('I7 the root GameMenu_checkTouchPoint calls neither selectUpSel nor selectSubTitle', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const calls = [];
  for (let a = 0x47208; a < 0x47304; a += 4) {
    const w = word(a);
    if ((w & 0x0f000000) === 0x0b000000) calls.push((a + 8 + ((w << 8) >> 6)) >>> 0);
  }
  assert.deepEqual(calls, [0x61c28, 0x5ba4c, 0x397d8, 0x61bfc], 'selectClear, isPointInZone, isSelectPopup, SelectTouchMenuList');
  assert.equal(word(0x2f68c) >>> 24, 0xeb, 'a LEAF (CharMenu) does call selectSubTitle');
});

test('I7 menu touch: the root has no pill row and no subtitle band; leaves keep both', () => {
  const root = menuAt(-1);
  const pill = (() => { for (let x = 0; x < 240; x += 1) if (topTabAt(x, 12) === 3) return x; return -1; })();
  const strip = (() => { for (let x = 0; x < 240; x += 1) if (stripTabAt(x, 200) === 3) return x; return -1; })();
  assert.equal(root.touch(pill, 12).verdict, 'consume', 'no hidden pill zone on the root');
  assert.deepEqual([root.state.overview, root.state.tab], [true, 0]);
  assert.equal(root.touch(120, 114).verdict, 'consume', 'the subtitle band is inert on the root');
  assert.equal(root.isOpen(), true);
  assert.equal(root.touch(strip, 200).verdict, 'strip-tab-move', 'the native strip two-step');
  assert.equal(root.touch(strip, 200).verdict, 'strip-tab');
  assert.equal(root.state.installed, 3);
  assert.equal(root.touch(pill + 27, 12).verdict, 'tab', 'a leaf installs the tapped pill at once');
  assert.equal(root.touch(120, 114).verdict, 'subtitle', 'a leaf\'s subtitle band backs out');
  assert.equal(root.state.overview, true);
});

test('I6 QuickMenu keys: the element reads LITERAL phone digits through the one key table (0x34 != -3 @0x6f8cc); host numpad 8 = UP (phone 0x32)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const m = /function rop2QmNativeKeyForEvent\(event\) \{([\s\S]*?)\n {4}\}/.exec(src);
  assert.ok(m, 'rop2QmNativeKeyForEvent present');
  assert.match(m[1], /rop2NativeKeyForBrowserKey\(event\.key, \{ numpad: true \}\)/);
  const k = (key) => rop2NativeKeyForBrowserKey(key, { numpad: true });
  assert.equal(k('8'), 0x32, 'browser 8 -> phone "2" (QuickMenu UP rows -1/0x32 @0x6fccc)');
  assert.equal(k('2'), 0x38, 'browser 2 -> phone "8" (QuickMenu DOWN rows -2/0x38 @0x708bc)');
  assert.equal(k('4'), 0x34, 'browser 4 stays the literal 0x34 (the @0x6f8cc step-back reads it, not -3)');
  assert.equal(k('5'), 0x35, 'browser 5 is phone "5" (MenuFrame_isOkKey @0x6132c accepts 0x35)');
  assert.equal(k(' '), null, 'Space is no phone key');
});

test('I8 GameFrame non-OK keys (CLR 0 1 3 * 7 9): latched at the press, their KeyProc arm runs on the next open frame', (t) => {
  // KeyProc table @0x44d9c (`addls pc,pc,r3,lsl #2` @0x44d94, index code+0x10).
  if (BIN) {
    const arms = [
      [0x44d9c, 0xea000048, -16, 'CLR → @0x44ec4 pause + GameMenu_OnMsgOpen'],
      [0x44e9c, 0xea000031, 0x30, "'0' → @0x44f68 QuikSave_OnMsgOpen(0)"],
      [0x44ea0, 0xea00002a, 0x31, "'1' → @0x44f50 initUseChar + changeCursor(0)"],
      [0x44ea8, 0xea000043, 0x33, "'3' → @0x44fbc QuickMenu_OnMsgOpen(1,1)"],
      [0x44e84, 0xea000042, 0x2a, "'*' → @0x44f94 situation"],
      [0x44eb8, 0xea000001, 0x37, "'7' → @0x44ec4 → OpenShortMenu"],
      [0x44ec0, 0xeaffffff, 0x39, "'9' → @0x44ec4 → OpenShortMenu"],
    ];
    for (const [addr, w, code, what] of arms) {
      assert.equal(word(addr), w, what);
      assert.equal(0x44d9c + 4 * (code + 0x10), addr, `${what}: table index code+0x10`);
      assert.ok(ROP2_GF_DEFERRED_KEYS.has(code), `${what} is a deferred arm`);
    }
    assert.equal(word(0x44d80), 0x1a000000, 'gate: bne @0x44d88 only when +0x370 bit 7 set');
    assert.equal(word(0x44d84), 0xe8bd8070, 'gate shut: return WITHOUT `str NOKEY` (the key stays latched)');
    assert.equal(word(0x43460), 0xe1520003, 'GameFrame_KeyPressed: latch only while NOKEY');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }
  assert.equal(ROP2_GF_DEFERRED_KEYS.has(-5), false, 'OK stays on the room cursor path');
  // Latch model: gated frames keep it, a release drops it, an open frame spends it.
  const latch = createRoP2KeyLatch();
  rop2GameFrameKeyPressed(latch, 0x33, 1000);
  assert.equal(rop2GameFrameKeyGate(latch, { titleBannerStep: 4 }), false);
  assert.equal(latch.code, 0x33, 'banner up: still latched');
  assert.equal(rop2GameFrameKeyGate(latch, { cameraState: 2 }), false);
  assert.equal(rop2GameFrameKeyGate(latch, {}), true, 'gate open: the arm runs');
  assert.equal(rop2GameFrameKeyProcTail(latch), 'cleared');
  rop2GameFrameKeyPressed(latch, 0x39, 2000);
  rop2GameFrameKeyReleased(latch);
  assert.equal(rop2GameFrameKeyGate(latch, {}), false, 'released before the gate opened: dropped');
  // The host wiring: keydown returns latched; the pump's KeyProc frame runs the arm.
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(src, /if \(ROP2_GF_DEFERRED_KEYS\.has\(nativeKey\)\) \{[\s\S]{0,600}?:world:latched`;\n\s*return;/);
  assert.match(src, /else if \(ROP2_GF_DEFERRED_KEYS\.has\(code\)\) \{[\s\S]{0,300}?rop2GameFrameKeyProcTail\(latch\);\s*verdict = rop2GameFrameKeyArm\(code\);/);
  // PC-3: the '1' arm is initUseChar FIRST, then changeCursor(0) — the port
  // must re-home the diverted item-use actor on the hero, not just the nav
  // cursor (native: bl @0x44f50 -> GameData_initUseChar @0x40090, whose
  // strb @0x400ac writes the hero byte to _useData+3).
  if (BIN) {
    assert.equal(word(0x44f50), 0xebffec4e, "'1' @0x44f50: bl GameData_initUseChar @0x40090");
    assert.equal(word(0x44f54), 0xe3a00000, "mov r0,#0 @0x44f54 (changeCursor arg)");
    assert.equal(word(0x44f58), 0xebffac8e, "'1' @0x44f58: bl Cursor_changeCursor @0x30198");
    assert.equal(word(0x400ac), 0xe5c23003, 'initUseChar @0x400ac: strb hero,[_useData,#3]');
    assert.equal(word(0x301c0), 0xe3530002, 'Cursor_changeCursor @0x301c0: cmp r3,#2 (foot guard)');
    assert.equal(word(0x301c4), 0x0a000010, 'Cursor_changeCursor @0x301c4: beq early return');
  } else {
    t.diagnostic('guest ELF not present: PC-3 word pins skipped');
  }
  const initCharPos = src.indexOf('g.useDataChar = g.heroChar;');
  const footGuardPos = src.indexOf("if (vis && vis.type === 2) {");
  assert.ok(initCharPos > 0 && initCharPos < footGuardPos, 'initUseChar runs BEFORE foot guard in rop2IdleCursorReset');
  assert.match(src, /g\.useDataChar = g\.heroChar;/,
    "rop2IdleCursorReset runs the initUseChar half (the diverted actor re-homes on the hero)");
  assert.match(src, /via: 'idleKey1'/,
    'the actor re-home is journalled as a host state effect');
});

test('I9 minigame load: LoadFrame owns the keypad with MainFrame_NullKey — a key before the mount is dropped', (t) => {
  if (BIN) {
    assert.equal(word(0x5b54c), 0xe79c2003, 'LoadFrame_SetElementFunc: ldr r2 = MainFrame_NullKey (GOT 0x8c0c8)');
    assert.equal(word(0x5b56c), 0xe1a03002, 'mov r3,r2: the SAME NullKey for press and release');
    assert.equal(word(0x5b6b8), 0xeb0031a0, 'LoadFrame_Finalize: bl MiniGame_SetElementFunc (only at the load end)');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(src, /if \(!rop2Mini && rop2GameStarted && rop2\.session\.wait === 'minigame'\) \{[\s\S]{0,300}?minigame-load:null-key`;\n\s*return;/);
});

test('S14-08: minigame input and clocks are gated until artwork loads (MiniGame_LoadMiniGame @0x67ce0, MiniGame_LoadRes @0x68810, LoadFrame_Finalize @0x5b6b8)', async (t) => {
  if (BIN) {
    assert.equal(word(0x67cf4), 0xebff6cf1, 'MiniGame_LoadMiniGame: bl GameFrame_TimerPause(1) freezes timer');
    assert.equal(word(0x5b760), 0xeb00342a, 'LoadFrame_Process: bl MiniGame_LoadRes loads art first');
    assert.equal(word(0x5b6b8), 0xeb0031a0, 'LoadFrame_Finalize: bl MiniGame_SetElementFunc only installs input callbacks after load');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }

  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(appSrc, /const\s+art\s*=\s*await\s+ensureRoP2MiniArt\(slot,\s*pending\);[\s\S]{0,250}rop2Mini\s*=\s*\{[\s\S]{0,100}slot,\s*state,\s*art/,
    'mountRoP2Minigame awaits ensureRoP2MiniArt before publishing rop2Mini');

  // Verify real production mountRoP2Minigame extracted from app.js:
  const match = appSrc.match(/async function mountRoP2Minigame\(\) \{([\s\S]*?)\n    \}\n/);
  assert.ok(match, 'mountRoP2Minigame extracted');

  let resolveArt = null;
  const pendingArtPromise = new Promise((res) => { resolveArt = res; });
  const ensureRoP2MiniArt = () => pendingArtPromise;

  const pendingReq = { type: 'minigame', slot: 6, backImgIdx: 0, mapBackImgIdx: 0 };
  const rop2 = { session: { pendingRequest: pendingReq, wait: 'minigame' }, content: null };
  const rop2Session = { minigameCreateCtx: () => ({ rng: () => 10, nowMs: 0 }) };
  const canvas = { dataset: {} };
  const rop2PublishWaitState = () => {};
  const publishRoP2MiniState = () => {};
  const rop2Host = { audio: { handle: () => {} } };

  const rop2KeyLatch = createRoP2KeyLatch();
  const mountFn = new Function(
    'createMiniGame', 'ensureRoP2MiniArt', 'rop2', 'rop2Session', 'canvas',
    'rop2PublishWaitState', 'publishRoP2MiniState', 'rop2Host', 'rop2KeyLatch',
    'rop2MiniGameKeyPressed', 'rop2MiniGameKeyReleased', 'rop2SetTouchPoint', 'env',
    'let rop2Mini = env.rop2Mini;\n' +
    'let rop2MiniMounting = env.rop2MiniMounting;\n' +
    match[0] + '\n' +
    'return (async () => { const p = mountRoP2Minigame(); env.rop2Mini = rop2Mini; env.rop2MiniMounting = rop2MiniMounting; await p; env.rop2Mini = rop2Mini; env.rop2MiniMounting = rop2MiniMounting; })();'
  );

  const env = { rop2Mini: null, rop2MiniMounting: false };
  const p = mountFn(
    rules.createMiniGame, ensureRoP2MiniArt, rop2, rop2Session, canvas,
    rop2PublishWaitState, publishRoP2MiniState, rop2Host, rop2KeyLatch,
    rop2MiniGameKeyPressed, rop2MiniGameKeyReleased, rop2SetTouchPoint, env
  );

  // 1. While artwork loading is pending: rop2Mini must remain null, and inputs
  // arriving during resource loading wait in the queue (S14-01: GameSurface
  // queueKey/queueTouch @0x3d1d4/@0x3d1f8 behind synchronous frame @0x3cfb2).
  assert.equal(env.rop2Mini, null, 'rop2Mini must not be published before artwork has loaded');
  assert.equal(env.rop2MiniMounting, true, 'resource loading is in progress');
  rop2.miniLoadInputs.push({ kind: 'keydown', key: 'Enter', codeNumpad: ROP2_KEY.OK, codeDigit: ROP2_KEY.OK });
  assert.equal(rop2KeyLatch.code, ROP2_NOKEY, 'queued input does not latch before MiniGame_SetElementFunc');

  // 2. Once artwork resolves: rop2Mini is published with intro popup and 0 clocks,
  // and queued input is delivered to MiniGame_KeyPressed for the next frame.
  resolveArt({ images: {} });
  await p;

  assert.ok(env.rop2Mini !== null, 'rop2Mini is published once artwork resolves');
  assert.equal(env.rop2Mini.state.popup, 'intro', 'intro popup is displayed once artwork loads');
  assert.equal(env.rop2Mini.clockMs, 0, 'clocks have not advanced during the loading stage');
  assert.equal(env.rop2Mini.slices, 0, 'no minigame slice has run beyond the loading frame');
  assert.equal(rop2KeyLatch.code, ROP2_KEY.OK, 'queued Enter latched after MiniGame_SetElementFunc');
  assert.equal(canvas.dataset.rop2SoftkeyTap, 'key:Enter:minigame');

  // 3. Loader slice advances playtime while chapter clock and minigame remain gated
  const loaderArmMatch = appSrc.match(/else\s+if\s*\(snap\.wait\s*===\s*'minigame'\)\s*\{([\s\S]*?)\n {6}\}/);
  assert.ok(loaderArmMatch, 'loader arm extracted from app.js');
  assert.match(loaderArmMatch[1], /accruePlayTime/,
    'loader arm accrues playtime during artwork loading');

  const testSession = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  testSession.pendingRequest = pendingReq;
  testSession.wait = 'minigame';
  testSession.game.timer2.limitMs = 180000;
  testSession.pauseGameTimer(true);

  setRoP2FrameSliceMs(52);
  const runLoaderSlice = new Function(
    'snap', 'rop2', 'rop2VmFn', 'sliceMs', 'rop2MiniMounting', 'mountRoP2Minigame',
    loaderArmMatch[1]
  );

  for (let i = 0; i < 10; i += 1) {
    runLoaderSlice(
      { wait: 'minigame' },
      { session: testSession },
      (name) => testSession[name],
      getRoP2FrameSliceMs(), // S14-02: the loader arm charges the admitted frame's measured interval (sliceMs)
      false,
      () => {}
    );
  }

  assert.equal(testSession.game.playTimeMs, 520, 'ten 52ms loading frames accrue 520ms playtime');
  assert.equal(testSession.game.timer2.elapsedMs, 0, 'chapter timer remains 0 during loading');
  assert.equal(testSession.game.timer2.paused, true, 'chapter timer remains paused during loading');

  const saveBytes = encodeRunSave(testSession.game);
  const decodedSave = decodeRunSave(saveBytes);
  assert.equal(decodedSave.playTimeMs, 520, 'save-visible playtime matches accrued value');

  restoreRoP2DefaultFrameSliceMs();
});

test('I10 EventMgr taps: stored at the press, read by the NEXT frame\'s EventMgr_Render head (checkTouchPoint before tickEvent)', (t) => {
  if (BIN) {
    assert.equal(word(0x3fcb8), 0xeb0070a8, 'EventMgr_Render: bl MainFrame_isTouchState');
    assert.equal(word(0x3fcc4), 0xebffe78e, 'bl EventMgr_checkTouchPoint (pending point only)');
    assert.equal(word(0x3fcc8), 0xeaffffa3, 'b @0x3fb5c: THEN the frame\'s tickEvent');
    assert.equal(word(0x3fb5c), 0xebffffa8, '@0x3fb5c: bl EventMgr_tickEvent');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const tap = /async function routeRoP2LogicalTap\(lx, ly[^)]*\) \{([\s\S]*?)\n {4}\}\n/.exec(src)?.[1] ?? '';
  assert.match(tap, /if \(rop2EventOwnsTouch\(snap\)\) \{[\s\S]{0,400}?verdict = rop2SetTouchPoint\(rop2KeyLatch, lx, ly\)[\s\S]{0,1600}?if \(verdict === undefined\) \{/,
    'the press only stores the point while EventMgr owns the frame');
  assert.doesNotMatch(tap, /rop2Host\.select\.handlePointer|rop2Host\.acquisition\.handlePointer|rop2AdvanceDialogueTap\(|cutDelay\(/,
    'no select / popup / dialogue / delay verdict at tap time');
  assert.match(src, /function rop2GameSlice\([\s\S]{0,160}?\) \{[\s\S]{0,500}?rop2EventTouchFrameHead\(\);[\s\S]{0,300}?let snap = null;/,
    'the frame head consumes it before the VM tick (tickEvent)');
});

test('I11 / S05-13: QuickMenu close discards parked touch via MainFrame_ElementPointXY -> initTouchPoint', (t) => {
  if (BIN) {
    // QuickMenu_Close @0x6f958 tails GameFrame_SetElementFunc @0x432f4
    assert.equal(word(0x6f990), 0xeaff4e57, 'QuickMenu_Close tails GameFrame_SetElementFunc @0x432f4');
    assert.equal(word(0x6f934), 0xeaff4e6e, 'pass OK arm: b GameFrame_SetElementFunc @0x432f4');
    // GameFrame_SetElementFunc @0x432f4 tails MainFrame_ElementPointXY @0x5bec8
    assert.equal(word(0x43378), 0xea0062d2, 'GameFrame_SetElementFunc tails MainFrame_ElementPointXY @0x5bec8');
    // MainFrame_ElementPointXY @0x5bec8 calls MainFrame_initTouchPoint @0x5be94
    assert.equal(word(0x5becc), 0xebfffff0, 'MainFrame_ElementPointXY calls MainFrame_initTouchPoint @0x5be94');
    // initTouchPoint clears _tPointX and _tPointY to -1
    assert.equal(word(0x5beb0), 0xe1c020b0, 'initTouchPoint clears X to -1');
    assert.equal(word(0x5beb4), 0xe1c120b0, 'initTouchPoint clears Y to -1');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }

  // The element: tap → CLR before the next frame → the parked point is discarded on close
  const content = { items: [], recipes: [], disassembly: [] };
  const world = {
    bag: [1, 2, 102, 84, -1, -1, -1, -1, -1, -1, -1, -1], roster: [], content,
    cursor: { type: 0, mot: 0, itemType: -1, slot: 0, shown: 1 }, useData: [-1, -1, 0], hero: 0,
  };
  const st = createRoP2QuickMenu();
  assert.equal(openRoP2QuickMenu(st, world, 1), true);
  rop2QuickMenuFrame(st);
  assert.equal(rop2QuickMenuTap(st, 173, 202), true);
  const out = rop2QuickMenuKey(st, -16);
  assert.equal(out.left, true);
  assert.equal(out.worldTap, undefined, 'pending touch is discarded and never forwarded as a world tap');
  assert.deepEqual(st.touch, [-1, -1], 'initTouchPoint clears element touch point to [-1, -1]');

  // Reopen on the same instance: nothing is pending
  assert.equal(openRoP2QuickMenu(st, world, 1), true);
  assert.deepEqual(st.touch, [-1, -1], 'reopen starts with cleared point');
  rop2QuickMenuFrame(st);
  assert.equal(st.loop, 0, 'no stale scroll');

  // The host: no close-transferred tap replay in app.js
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.doesNotMatch(src, /rop2QmClosedTap/, 'no close-transferred tap stash in app.js');
  assert.doesNotMatch(src, /fromQmClose/, 'no close-transferred router flag in app.js');
});

/* ----------------------------------------------------------------- I12 --- */

test("I12 guest words: the sky-busy head gate returns before any key handling at phase<=2; '#' never sets the skip while loaded", (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x3d2d0, 0xe5d214e0, 'KeyPressed: ldrb r1,[r2,#0x4e0] (sky loaded)'],
    [0x3d2d4, 0xe3510000, 'cmp r1,#0'],
    [0x3d2d8, 0x1a00001b, 'bne → the phase test'],
    [0x3d34c, 0xe5d224e1, 'ldrb r2,[r2,#0x4e1] (phase)'],
    [0x3d350, 0xe3520002, 'cmp r2,#2'],
    [0x3d354, 0x8affffe0, 'bhi → normal handling (phase 3+)'],
    [0x3d358, 0xeaffffdb, 'b → return: phase<=2 ignores the key'],
    [0x3d378, 0xe3550023, "cmp r5,#0x23 ('#')"],
    [0x3d38c, 0xe5d634e0, "'#': ldrb r3,[r6,#0x4e0]"],
    [0x3d390, 0xe3530000, 'cmp r3,#0'],
    [0x3d398, 0x05c63017, 'strbeq r3,[r6,#0x17]: the skip is set only while UNLOADED'],
  ];
  for (const [addr, w, why] of pins) assert.equal(word(addr), w, `${addr.toString(16)}: ${why}`);
});

test("I12 the sky ignores '#': a loaded sky at any phase rejects the Pack-2 skip arm; unloaded accepts", () => {
  assert.equal(typeof rop2Sky.rop2SkyIgnoresHash, 'function', 'sky.js exports the KeyPressed sky gate');
  const { rop2SkyIgnoresHash } = rop2Sky;
  for (const phase of [0, 1, 2, 3]) {
    assert.equal(rop2SkyIgnoresHash({ loaded: 1, phase, hold: 0, counter: 0, drawn: null }), true,
      `loaded phase ${phase}: '#' is ignored`);
  }
  assert.equal(rop2SkyIgnoresHash({ loaded: 0, phase: 0xff, hold: 0, counter: 0, drawn: null }), false,
    'freed sky (op25[0]): the arm stays');
  assert.equal(rop2SkyIgnoresHash({ loaded: 0, phase: 0, hold: 0, counter: 0, drawn: null }), false,
    'fresh sky: the arm stays');
  assert.equal(rop2SkyIgnoresHash(null), false, 'no sky cell: the arm stays');
  assert.equal(rop2SkyIgnoresHash(undefined), false);
});

test("I12 wiring: the Pack-2 '#' arm (phone key + right softkey) consults the sky gate before arming skip", () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(src, /from '\.\/game\/rop2\/sky\.js'/, 'app.js imports the sky gate');
  assert.match(src, /async function rop2MovieSkipArm\(snap\) \{[\s\S]{0,800}?rop2SkyIgnoresHash\(session\?\.sky\)/,
    "rop2MovieSkipArm checks the gate first (both '#' entries funnel through it)");
});

/* ---------------- P2CI-01/F2: a world tap's OK is refused while latched --- */

test('P2CI-01 world touch vs an occupied GameFrame latch: the Y-then-X move stands, the touch -5 is refused', () => {
  // Map 0 (275x206): showX 0 / showY 97, initial camera (17, 0) — the record's
  // geometry: logical (41,155) lands on the door at world (58,58), event 4.
  const view = rop2MapViewRect(275, 206);
  assert.deepEqual([view.showX, view.showY, view.camX, view.camY], [0, 97, 17, 0]);
  const cursor = cursorInitRoP2(view, -1);
  const camera = { x: view.camX, y: view.camY };
  const world = {
    doors: [{ x: 58, y: 58, w: 20, h: 20, eventId: 4, state: 0 }],
    objects: [], zones: [], edgeMap: [],
  };
  const tap = { g: { titleBannerStep: -1 }, logicalX: 41, logicalY: 155, cursor, camera, view, world, cameraState: 0 };
  const free = resolveWorldTapRoP2(tap);
  assert.equal(free.type, 'hotspot');
  assert.equal(free.eventId, 4);
  assert.deepEqual([free.cursor.x, free.cursor.y], [58, 58]);
  // A held direction (GameFrame_KeyPressed @0x43460 refuses the touch's -5
  // while _iKeyCode is occupied — @0x43468 returns, the store is @0x43478):
  // same move, same camera, checkObject still ran — but move-only, no press.
  const busy = resolveWorldTapRoP2({ ...tap, keyLatched: true });
  assert.equal(busy.type, 'move');
  assert.equal(busy.latchBusy, true);
  assert.deepEqual([busy.cursor.x, busy.cursor.y], [free.cursor.x, free.cursor.y], 'forTouchMoveY/X test the OK latch, not _iKeyCode');
  assert.deepEqual(busy.camera, free.camera);
  assert.equal(busy.hover.latched, true, 'the move tail still ran checkObject');
  assert.equal(busy.hover.eventId, 4);
  // Behind the camera gate the refused touch leaves nothing pending either.
  const gated = resolveWorldTapRoP2({ ...tap, keyLatched: true, cameraState: 2 });
  assert.equal(gated.type, 'move');
  assert.equal(gated.latchBusy, true);
  assert.equal(gated.okPending, undefined, 'the refused -5 never pends (the slot is untouched)');
});

test('P2CI-01 wiring: the world tap threads the latch into the verdict and a refused touch moves without pressing', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const tapStart = src.indexOf('async function handleRoP2WorldTap(');
  const tapBody = src.slice(tapStart, src.indexOf('\n    }\n', tapStart));
  assert.match(tapBody, /keyLatched: rop2KeyLatch\.code !== ROP2_NOKEY/, 'the tap verdict sees the GameFrame latch');
  assert.match(tapBody, /if \(verdict\.latchBusy === true\) \{/, 'the refused touch takes the move-only path');
  assert.match(tapBody, /return 'world:move:latch-busy';/, '... and reports it');
  const busyStart = tapBody.indexOf('if (verdict.latchBusy === true)');
  const busyBlock = tapBody.slice(busyStart, tapBody.indexOf("return 'world:move:latch-busy';", busyStart));
  assert.doesNotMatch(busyBlock, /rop2PublishRoomCursor\(nav, 'press'\)|rop2WorldOkPending = \{/, 'no OK motion, no dispatch');
});

/* ---------------- F3: keyboard OK runs on the KeyProc frame, not keydown --- */

test('F3 kb-ok-timing: the OK press runs on the KeyProc frame — press+release within one frame is lost, a shut gate keeps it', (t) => {
  if (BIN) {
    assert.equal(word(0x44dc8), 0xea000096, 'case 11 (-5) → Cursor_pressOkKey @0x45028');
    assert.equal(word(0x44eb0), 0xea00005c, "'5' → Cursor_pressOkKey @0x45028");
    assert.equal(word(0x45028), 0xebffaeff, 'bl Cursor_pressOkKey @0x30c2c');
    assert.equal(word(0x450cc), 0xe5823000, 'KeyReleased clears the latch');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }
  // press → open KeyProc: the press runs, the tail spends it
  const held = createRoP2KeyLatch();
  assert.equal(rop2GameFrameKeyPressed(held, ROP2_KEY.OK, 1000), true);
  assert.equal(rop2GameFrameKeyGate(held, {}), true);
  assert.equal(rop2GameFrameKeyProcTail(held), 'cleared');
  // press + release within one frame: NOKEY at KeyProc — the OK is lost
  const quick = createRoP2KeyLatch();
  rop2GameFrameKeyPressed(quick, ROP2_KEY.OK, 2000);
  rop2GameFrameKeyReleased(quick);
  assert.equal(rop2GameFrameKeyGate(quick, {}), false);
  // gate shut: the OK stays latched for the open frame (never dropped)
  const gated = createRoP2KeyLatch();
  rop2GameFrameKeyPressed(gated, ROP2_KEY.OK, 3000);
  assert.equal(rop2GameFrameKeyGate(gated, { cameraState: 1 }), false);
  assert.equal(gated.code, ROP2_KEY.OK);
  assert.equal(rop2GameFrameKeyGate(gated, { titleBannerStep: 3 }), false);
  assert.equal(gated.code, ROP2_KEY.OK);
  // the host: keydown latches OK for the pump; the pump's KeyProc arm presses
  // and spends; nothing presses at the key event
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(src, /if \(mapped === 'OK'\) \{[\s\S]{0,700}?key:OK:world:latched`;\n\s*return;/, 'keydown latches OK like the other arms');
  assert.match(src, /else if \(code === -5 \|\| code === 0x35\) \{[\s\S]{0,500}?rop2IdlePressOk\(\)/, 'the KeyProc frame presses it (case 11)');
  assert.doesNotMatch(src, /world:ok-pending/, 'no immediate press at the key event');
});

/* ---------------- F4: unflagged -999 ani records shadow later hotspots --- */

test('F4 deco-shadow: an unflagged -999 ani record shadows later hotspots in scan order and clears hover', (t) => {
  if (BIN) {
    assert.equal(word(0x6e158), 0xe31a0902, 'loader: tst flag,#0x8000');
    assert.equal(word(0x6e168), 0x059d3018, 'no flag: id -999');
    assert.equal(word(0x6e17c), 0x01c531b4, 'strheq id');
    assert.equal(word(0x30a0c), 0xe3a03b3f, 'checkObject builds 0xfc00');
    assert.equal(word(0x30a10), 0xe2833019, '+ 0x19 = 0xfc19');
    assert.equal(word(0x30a14), 0xe1520003, 'cmp id');
    assert.equal(word(0x30a18), 0x03a03000, 'moveq hover,0');
    assert.equal(word(0x30a20), 0x05c13000, 'strbeq hover');
    assert.equal(word(0x30a24), 0xeaffff49, 'branch out: later sprites/zones shadowed');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }
  // scene-4 shape at overlapping motions: the deco record first, the event-3
  // hotspot behind it, both under the cursor
  const cursor = { x: 78, y: 112 };
  const deco = { x: 78, y: 112, eventId: -999, enabled: true, rect: { x: -5, y: -5, w: 10, h: 10 } };
  const hot = { x: 80, y: 114, eventId: 3, enabled: true, rect: { x: -4, y: -4, w: 8, h: 8 } };
  const shadowed = hitTestRoP2(cursor, { objects: [deco, hot] });
  assert.deepEqual(
    { latched: shadowed.latched, eventId: shadowed.eventId, kind: shadowed.kind, index: shadowed.index },
    { latched: false, eventId: ROP2_EVENT_NONE, kind: null, index: 0 },
    'the -999 record stops the scan; event 3 never latches',
  );
  const alone = hitTestRoP2(cursor, { objects: [hot] });
  assert.deepEqual([alone.latched, alone.eventId], [true, 3], 'without the deco the hotspot latches');
  const vis = cursorVisualAfterRefreshRoP2({ ...cursorVisualInitRoP2(), hover: 1 }, { edgeDir: ROP2_EDGE_NONE, hover: shadowed }, []);
  assert.equal(vis.hover, 0, 'strbeq @0x30a20 clears hover on the shadow hit');
  // the host list keeps non-event sprites in order as id -999 (current-motion
  // box + shown) instead of skipping them
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(src, /const eventId = Number\.isInteger\(placed\.eventId\) \? placed\.eventId : ROP2_EVENT_NONE;/);
  assert.doesNotMatch(src, /if \(!Number\.isInteger\(placed\.eventId\)\) continue;/);
});

/* ---------------- F5: SetFirstDraw rescans checkObject on return-to-idle --- */

test('F5 handoff-rescan: the first idle frame re-runs checkObject at the stationary cursor (SetFirstDraw)', async (t) => {
  if (BIN) {
    assert.equal(word(0x4328c), 0xe3a03001, 'SetFirstDraw: mov r3,#1');
    assert.equal(word(0x43290), 0xe5c03004, 'strb [+0x4]');
    assert.equal(word(0x4590c), 0xeb00af41, 'bl SM_PlayBg(1)');
    assert.equal(word(0x45910), 0xebffab79, 'bl Cursor_checkObject');
    assert.equal(word(0x4592c), 0xe5c03004, 'clear [+0x4]');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }
  const { cursorHandoffRescanRoP2 } = await import('../src/game/rop2/cursor2.js');
  assert.equal(typeof cursorHandoffRescanRoP2, 'function', 'the stationary checkObject-only rescan');
  // scene 0 event 1 at sprite 1, cursor (109,107): pre-event the hotspot
  // latches; after function 2 empties its box the rescan misses — unmoved.
  const cursor = { x: 109, y: 107, edgeDir: ROP2_EDGE_NONE, eventId: 1 };
  const live = { objects: [{ x: 122, y: 117, eventId: 1, enabled: true, rect: { x: -20, y: -15, w: 30, h: 25 } }] };
  const hit = cursorHandoffRescanRoP2(cursor, live);
  assert.deepEqual([hit.hover.latched, hit.hover.eventId, hit.cursor.eventId], [true, 1, 1]);
  const consumed = { objects: [{ x: 122, y: 117, eventId: 1, enabled: true, rect: { x: 0, y: 0, w: 0, h: 0 } }] };
  const miss = cursorHandoffRescanRoP2(cursor, consumed);
  assert.deepEqual([miss.hover.latched, miss.cursor.eventId], [false, ROP2_EVENT_NONE]);
  assert.deepEqual([miss.cursor.x, miss.cursor.y], [109, 107], 'no cursor move');
  assert.equal(miss.edgeDir, ROP2_EDGE_NONE, 'no edge re-run');
  const vis = cursorVisualAfterRefreshRoP2({ ...cursorVisualInitRoP2(), hover: 1 }, miss, []);
  assert.equal(vis.hover, 0, 'the stuck highlight clears on the first idle frame');
  // the pump runs it on idle room slices and publishes the visual result
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(src, /const rescanned = cursorHandoffRescanRoP2\(nav\.cursor, rop2WorldData\(\)\);/);
  assert.match(src, /rop2PublishRoomCursor\(nav, 'refresh', \{ refreshed: \{ edgeDir: rescanned\.edgeDir, hover: rescanned\.hover, objectOnly: true \} \}\);/);
});

/* -------- F7: a parked point dies on the menu/quickmenu/quicksave frame --- */

test('F7 parked-touch: a point parked under one owner dies on the menu/quickmenu/quicksave frame (never leaks to the resume path)', (t) => {
  if (BIN) {
    assert.equal(word(0x63e44), 0xebffe045, 'MenuFrame_Render: bl isTouchState');
    assert.equal(word(0x63324), 0xeaffe2da, 'checkTouchPoint tails to initTouchPoint (clears even on a miss)');
    assert.equal(word(0x5be2c), 0xe35c0000, 'setTouchPoint: pending-x test');
    assert.equal(word(0x5be30), 0xc12fff1e, 'x > 0: the new press drops');
    assert.equal(word(0x5be34), 0xe1c200b0, 'store X');
    assert.equal(word(0x5be40), 0xe1c310b0, 'store Y');
    // QuikSave_Render @0x465e4: ProcessSave @0x465f0 FIRST, then the pending
    // point (@0x46654 isTouchState -> @0x46670 QuikSave_checkTouchPoint), so
    // the consume uses the post-ProcessSave step.
    assert.equal(word(0x465f0), 0xebffffc7, 'QuikSave_Render: bl SysMenu_ProcessSave @0x46514');
    assert.equal(word(0x46654), 0xeb005641, 'QuikSave_Render: bl MainFrame_isTouchState @0x5bf60');
    assert.equal(word(0x46670), 0xeafffd00, 'QuikSave_Render: b QuikSave_checkTouchPoint @0x45a78');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }
  // tap while a select owns input (parked), short menu opens before the next
  // frame: the menu frame consumes-or-clears it exactly once — the resumed
  // select never sees it.
  const latch = createRoP2KeyLatch();
  assert.equal(rop2SetTouchPoint(latch, 120, 200), true);
  assert.deepEqual(rop2TakeTouchPoint(latch), { x: 120, y: 200 }, 'the owning frame takes it');
  assert.equal(rop2TakeTouchPoint(latch), null, 'exactly once — nothing leaks to the resume path');
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  // S10-05: GameMenu_Process @0x45988 is a bare `bx lr`; the notebook frame consumes the parked
  // point in its Render TAIL (GameMenu_Render @0x49928/@0x4993c), i.e. right after the scheduled
  // paint (rop2MenuRenderTailTouch), exactly once — still never leaking to the resume path.
  assert.match(
    src,
    /async function rop2MenuRenderTailTouch\(\)\s*\{[^}]*?rop2TakeTouchPoint\(rop2KeyLatch\);/,
    'menu frames consume the parked point (Render tail)',
  );
  assert.match(
    src,
    /rop2RepaintScheduled\(\)\.then\(\(\) => rop2MenuRenderTailTouch\(\)\)/,
    'the tail runs after the scheduled paint of the same frame',
  );
  const qm = src.indexOf('} else if (rop2Qm.open) {');
  assert.ok(qm >= 0);
  const save = src.indexOf('} else if (rop2WorldSaveStep !== 0) {');
  assert.ok(save > qm);
  assert.match(src.slice(qm, save), /rop2TakeTouchPoint\(rop2KeyLatch\);/, 'quickmenu frames consume the parked point');
  assert.ok(save >= 0);
  const saveBranch = src.slice(save, save + 1400);
  assert.doesNotMatch(saveBranch, /rop2TakeTouchPoint\(rop2KeyLatch\);/,
    'S22-11: the save branch does NOT consume before SysMenu_ProcessSave');
  const advance = src.indexOf('rop2WorldSaveAdvance();');
  assert.ok(advance >= 0);
  const saveFrame = src.slice(advance, advance + 800);
  assert.match(saveFrame, /rop2CollectionSaveAdvance\(\);[\s\S]{0,400}?rop2SaveTouchFrameHead\(\);/,
    'S22-11: the quicksave point is consumed after ProcessSave (QuikSave_Render @0x465f0 then @0x46654)');
  const helper = src.slice(src.indexOf('function rop2SaveTouchFrameHead'), src.indexOf('async function routeRoP2LogicalTap'));
  assert.match(helper, /rop2TakeTouchPoint\(rop2KeyLatch\)[\s\S]{0,400}?rop2WorldSaveModalInput\(\)/,
    'the owner frame takes the stored point and evaluates QuikSave_KeyPressed at the post-save step');
});

test('S05-01: MainFrame_setTouchPoint @0x5be18 parks idle points; GameFrame_Process @0x458b4 consumes before KeyProc', (t) => {
  if (BIN) {
    assert.equal(word(0x5be2c), 0xe35c0000, 'setTouchPoint: cmp ip,#0');
    assert.equal(word(0x5be30), 0xc12fff1e, 'x > 0: bxgt lr (refuse second press)');
    assert.equal(word(0x5be34), 0xe1c200b0, 'store X');
    assert.equal(word(0x5be40), 0xe1c310b0, 'store Y');
    assert.equal(word(0x458d8), 0xeb0059a0, 'GameFrame_Process: bl isTouchState @0x5bf60');
    assert.equal(word(0x458e4), 0xebfffd14, 'GameFrame_Process: bl KeyProc @0x44d3c (after touch)');
    assert.equal(word(0x45934), 0xebfff548, 'touch branch: bl checkTouchPoint @0x42e5c');
    assert.equal(word(0x42ddc), 0xe3a00031, 'selectQuickMenu cell 0: mov r0, #0x31');
    assert.equal(word(0x42e04), 0xe3a00033, 'selectQuickMenu cell 1: mov r0, #0x33');
    assert.equal(word(0x42e1c), 0xe3a00037, 'selectQuickMenu cell 2: mov r0, #0x37');
    assert.equal(word(0x42e34), 0xe3a00039, 'selectQuickMenu cell 3: mov r0, #0x39');
    assert.equal(word(0x42d9c), 0xe3a00030, 'selectQuickMenu cell 4: mov r0, #0x30');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }
  const latch = createRoP2KeyLatch();
  assert.equal(rop2SetTouchPoint(latch, 100, 150), true, 'first press is stored');
  assert.equal(rop2SetTouchPoint(latch, 120, 160), false, 'second press with x>0 is refused');
  assert.deepEqual(latch.touch, { x: 100, y: 150 }, 'first point preserved');

  // S22-01 / S05-V02: MainFrame_setTouchPoint @0x5be18 x == 0 allows replacement
  const latchZero = createRoP2KeyLatch();
  assert.equal(rop2SetTouchPoint(latchZero, 0, 150), true, 'first press at x=0');
  assert.equal(rop2SetTouchPoint(latchZero, 120, 160), true, 'replacement permitted when pending x == 0');
  assert.deepEqual(latchZero.touch, { x: 120, y: 160 });
  assert.deepEqual(rop2TakeTouchPoint(latch), { x: 100, y: 150 }, 'consumed at frame head');
  assert.equal(rop2TakeTouchPoint(latch), null);

  // Mixed touch/key regression: Up1000/release, first quick-cell touch1060 at (60,370), Up1180
  const mixedLatch = createRoP2KeyLatch();
  rop2GameFrameKeyPressed(mixedLatch, ROP2_KEY.UP, 1000);
  rop2GameFrameKeyReleased(mixedLatch);
  assert.equal(mixedLatch.bKey, ROP2_KEY.UP);
  assert.equal(mixedLatch.beforeTime, 1000);

  const hit = hitTestRoP2IdleBottom(60, 370, ROP2_HUD_DESCRIPTOR);
  assert.deepEqual(hit, { key: '1', action: 'cursor-reset' });
  const nativeKey = hit.key === 'CLR' ? ROP2_KEY.CLR : (hit.key === '*' ? ROP2_KEY.STAR : (0x30 + Number(hit.key)));
  assert.equal(nativeKey, 49);
  assert.equal(rop2GameFrameKeyPressed(mixedLatch, nativeKey, 1060), true);
  assert.equal(mixedLatch.bKey, 49, 'bKey updated to 49 after touch');
  assert.equal(mixedLatch.beforeTime, 1060, 'beforeTime updated to 1060');
  assert.equal(mixedLatch.doubleClick, false, 'doubleClick is 0');

  // KeyProc tail clears code to NOKEY
  rop2GameFrameKeyProcTail(mixedLatch);
  assert.equal(mixedLatch.code, ROP2_NOKEY);

  // Up pressed at 1180ms: doubleClick must NOT be armed
  rop2GameFrameKeyPressed(mixedLatch, ROP2_KEY.UP, 1180);
  assert.equal(mixedLatch.doubleClick, false, 'doubleClick is NOT armed because bKey was 49');
  const step = rop2CursorMoveStep(mixedLatch, 0, 1180);
  assert.equal(step.delta, -6, 'moves standard step (-6), not jump (-40)');
  assert.equal(step.motion, null, 'no jump motion');

  // All idle zones map to deferred keys
  for (const zone of ROP2_HUD_DESCRIPTOR.idleZones) {
    const k = zone.key === 'CLR' ? ROP2_KEY.CLR : (zone.key === '*' ? ROP2_KEY.STAR : (0x30 + Number(zone.key)));
    assert.ok(ROP2_GF_DEFERRED_KEYS.has(k), `zone key ${zone.key} (${k}) in ROP2_GF_DEFERRED_KEYS`);
  }

  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(src, /verdict = rop2SetTouchPoint\(rop2KeyLatch, lx, ly\) \? 'room:touch-pending' : 'room:touch-dropped';/);
  assert.match(src, /rop2WorldTouchFrameHead\(\);[\s\S]*?rop2GameFrameKeyProcFrame\(animSnap\);/);
  assert.match(src, /const latched = rop2GameFrameKeyPressed\(rop2KeyLatch, nativeKey, Date\.now\(\), Date\.now\(\)\);/);
});

test('S05-05: Touch OK posts -5 to GameFrame latch, breaking direction double-press chain', (t) => {
  if (BIN) {
    assert.equal(word(0x42f6c), 0xe3e00004, 'checkTouchPoint: mvn r0,#4 (-5)');
    assert.equal(word(0x434bc), 0xe5823000, 'KeyPressed: str r3,[r2] (save _iBKeyCode)');
    assert.equal(word(0x434c4), 0xe1c140f0, 'KeyPressed: strd r4,r5,[r1] (save _lBeforClickTime)');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }
  const latch = createRoP2KeyLatch();
  // Up pressed at t=1000ms
  assert.equal(rop2GameFrameKeyPressed(latch, -3, 1000), true); // -3 is UP
  assert.equal(latch.bKey, -3);
  assert.equal(latch.doubleClick, false);
  rop2GameFrameKeyReleased(latch);

  // Room tap at t=1060ms posts OK (-5)
  assert.equal(rop2GameFrameKeyPressed(latch, ROP2_KEY.OK, 1060), true);
  assert.equal(latch.bKey, ROP2_KEY.OK, 'bKey updated to -5');
  rop2GameFrameKeyReleased(latch);

  // Up pressed again at t=1180ms (within 180ms of first Up, but intervening tap broke chain)
  assert.equal(rop2GameFrameKeyPressed(latch, -3, 1180), true);
  assert.equal(latch.doubleClick, false, 'doubleClick is NOT armed because bKey was -5');

  // Verify app.js wires rop2GameFrameKeyPressed into handleRoP2WorldTap
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(src, /rop2GameFrameKeyPressed\(rop2KeyLatch, ROP2_KEY\.OK, performance\.now\(\), performance\.now\(\)\);/);
});

test('S05-07: Map-title banner routes touch through EventMgr_checkTouchPoint and accepts SKIP softkey', (t) => {
  if (BIN) {
    // EventMgr_checkTouchPoint @0x39b04 calls MainFrame_checkPointSoftKey @0x5bb2c
    assert.equal(word(0x39b64), 0xeb0087f0, 'checkTouchPoint calls checkPointSoftKey @0x5bb2c');
    // MainFrame_checkPointSoftKey @0x5bb84 posts '#' (0x23) for right softkey
    assert.equal(word(0x5bb84), 0xe3a00023, 'checkPointSoftKey posts # (0x23) for right softkey');
    // EventMgr_KeyPressed @0x3d378 handles '#' by setting skip = 1 ([r6, #0x17])
    assert.equal(word(0x3d378), 0xe3550023, 'EventMgr_KeyPressed tests # (0x23)');
    // EventMgr_movieSkip @0x3b620 frees title image and sets titleBannerStep to -1
    assert.equal(word(0x3b620), 0xeb0021b9, 'movieSkip frees title image @0x43d0c');
    assert.equal(word(0x3b630), 0xe5c32370, 'movieSkip stores -1 to em+0x370');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }

  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  // EventMgr owns touch during title wait. S17-R3-02 made the terminal waits
  // conditional (they belong to EventMgr only once the free frame painted),
  // so the invariant is now: the only unconditional non-owner is minigame and
  // 'title' never appears in this predicate.
  const ownsMatch = src.match(/function rop2EventOwnsTouch\(snap\) \{[\s\S]*?\n    \}/);
  assert.ok(ownsMatch, 'rop2EventOwnsTouch body found');
  assert.match(ownsMatch[0], /if \(snap\.wait === 'minigame'\) return false;/,
    'rop2EventOwnsTouch keeps minigame as the unconditional non-owner');
  assert.doesNotMatch(ownsMatch[0], /snap\.wait === 'title'/,
    'rop2EventOwnsTouch does not exclude title wait');
  // Off-softkey touch during title wait reports banner refusal without ticking banner
  assert.match(src, /\} else if \(snap\.wait === 'title'\) \{[\s\S]*?rop2PublishWorldGate\('banner'\);[\s\S]*?verdict = 'consume-gated:banner';/,
    'rop2EventTouchFrame handles off-softkey banner refusal');
  // routeRoP2LogicalTap does not swallow title touches before event routing
  assert.doesNotMatch(src, /if \(snap\.wait === 'title'\) \{[\s\S]{0,100}worldInputEnabledRoP2/,
    'routeRoP2LogicalTap no longer swallows title banner touch ahead of EventMgr');
});

test('S05-11: Keyboard OK is armed in GameFrame_KeyProc before room animation tick and completes on frame 4', (t) => {
  if (BIN) {
    // GameFrame_Process @0x458b4 runs GameFrame_KeyProc @0x458e4
    assert.equal(word(0x458e4), 0xebfffd14, 'GameFrame_Process calls GameFrame_KeyProc @0x458e4');
    // GameFrame_Render @0x45858 runs Map_drawMap @0x5fc0c
    assert.equal(word(0x45858), 0xeb006612, 'GameFrame_Render calls Map_drawMap @0x45858');
    // Map_drawMap calls Cursor_drawCursor @0x5f6e4
    assert.equal(word(0x5f6e4), 0xebff45f3, 'Map_drawMap calls Cursor_drawCursor @0x5f6e4');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }

  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  // In rop2GameSlice idle branch, rop2GameFrameKeyProcFrame must run BEFORE rop2.advanceRoomTick()
  const sliceFn = src.slice(src.indexOf('function rop2GameSlice'));
  const sliceBody = sliceFn.slice(0, sliceFn.indexOf('function syncRoP2SurfaceTransitions'));
  const keyProcIdx = sliceBody.indexOf('rop2GameFrameKeyProcFrame(animSnap);');
  const advanceTickAfterKeyProc = sliceBody.indexOf('rop2.advanceRoomTick();', keyProcIdx);
  assert.ok(keyProcIdx > 0, 'rop2GameFrameKeyProcFrame present');
  assert.ok(advanceTickAfterKeyProc > keyProcIdx, 'KeyProc runs BEFORE advanceRoomTick in rop2GameSlice idle branch');
});

test('S05-14: GameFrame_drawTimer @0x457b4..0x457b8 invokes GameFrame_KeyReleased on timerAlarm', (t) => {
  if (BIN) {
    // GameFrame_drawTimer alarm path:
    // 0x457b0: bl EventMgr_dispatchEvent (0x3f938)
    assert.equal(word(0x457b0), 0xebffe860, 'bl EventMgr_dispatchEvent @0x3f938');
    // 0x457b4: mvn r0, #4 (-5)
    assert.equal(word(0x457b4), 0xe3e00004, 'mvn r0, #4 (-5)');
    // 0x457b8: bl GameFrame_KeyReleased (0x45068)
    assert.equal(word(0x457b8), 0xebfffe2a, 'bl GameFrame_KeyReleased @0x45068');
    // 0x457bc: strb r5, [r6] (tickAlarmEventId = -1)
    assert.equal(word(0x457bc), 0xe5c65000, 'strb tickAlarmEventId = -1');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }

  // Unit parity: latch clearing on timerAlarm
  const latch = createRoP2KeyLatch();
  rop2GameFrameKeyPressed(latch, -3, 1000); // UP pressed
  latch.ctime = 600; // held past 500ms
  latch.fastMotion = true;
  assert.equal(latch.code, -3);
  assert.equal(latch.fastMotion, true);

  // When timer alarm fires, GameFrame_KeyReleased is invoked
  rop2GameFrameKeyReleased(latch);
  assert.equal(latch.code, ROP2_NOKEY, 'cleared to NOKEY');
  assert.equal(latch.ctime, 0, 'ctime reset to 0');
  assert.equal(latch.fastMotion, false, 'fastMotion cleared');

  // Verify app.js wires rop2.session.onTimerAlarm to rop2GameFrameKeyReleased
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(src, /rop2\.session\.onTimerAlarm\s*=\s*\(\)\s*=>\s*\{[\s\S]*?rop2GameFrameKeyReleased\(rop2KeyLatch\);/);
});

test('S05-15: Event conditions 1 and 11 evaluate liveCursorType (foot type 2 bypasses item branches)', async (t) => {
  if (BIN) {
    // EventMgr_onConditions case 1 calls Cursor_getCursorType @0x303b0
    assert.equal(word(0x3f2a8), 0xebffc440, 'case 1 calls Cursor_getCursorType');
    // EventMgr_onConditions case 11 calls Cursor_getCursorType @0x303b0
    assert.equal(word(0x3f43c), 0xebffc3db, 'case 11 calls Cursor_getCursorType');
    assert.equal(word(0x3f444), 0xe3500401, 'case 11 checks cursor type == 1');
    // Cursor_checkObject calls Cursor_changeFootCursor @0x30108 on open door
    assert.equal(word(0x30c08), 0xebfffd3e, 'Cursor_checkObject calls Cursor_changeFootCursor');
    // Cursor_doingOkKey dispatches door event
    assert.equal(word(0x30e1c), 0xeb003af1, 'Cursor_doingOkKey calls checkAndDoEvent');
    // EventMgr_setItemScript @0x3b050 (opcode 30) calls Cursor_setItemCursor(-1, 0)
    assert.equal(word(0x3b078), 0xebffd480, 'opcode 30 calls Cursor_setItemCursor(-1, 0)');
    // Cursor_setItemCursor(-1) disarm sequence:
    assert.equal(word(0x302ac), 0xe5d32012, 'setItemCursor loads type at +0x12');
    assert.equal(word(0x302b0), 0xe3520001, 'setItemCursor compares type == 1');
    assert.equal(word(0x302b4), 0x03a02000, 'setItemCursor moveq r2, #0');
    assert.equal(word(0x302b8), 0x05c32012, 'setItemCursor strbeq r2, [+0x12]');
    assert.equal(word(0x302c0), 0xe3520002, 'setItemCursor compares type == 2 (foot)');
    assert.equal(word(0x302c8), 0xe5d32019, 'setItemCursor loads savedType at +0x19');
    assert.equal(word(0x302cc), 0xe3520001, 'setItemCursor compares savedType == 1');
    assert.equal(word(0x302d0), 0x03a02000, 'setItemCursor moveq r2, #0');
    assert.equal(word(0x302d4), 0x05c32019, 'setItemCursor strbeq r2, [+0x19]');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }

  // Session VM parity with item equipped
  const session = new RoP2GameSession({
    maps: new Map(), sprites: [], gamePack: ROP2_PACK, clearCount: 0,
  });
  session.game.cursorType = 1;
  session.game.useData = [104, 0, -1];

  // Default / equipped mode: cond 1(1) and cond 11(104) are true
  assert.equal(session.evaluateCondition({ code: 1, operands: Uint8Array.from([1]), offset: 0 }, 3), true);
  assert.equal(session.evaluateCondition({ code: 11, operands: Uint8Array.from([104]), offset: 0 }, 3), true);

  // When hovering on open door, liveCursorType becomes 2 (foot)
  session.game.liveCursorType = 2;
  assert.equal(session.evaluateCondition({ code: 1, operands: Uint8Array.from([1]), offset: 0 }, 3), false,
    'cond 1(1) is false under live foot cursor (type 2 !== 1)');
  assert.equal(session.evaluateCondition({ code: 11, operands: Uint8Array.from([104]), offset: 0 }, 3), false,
    'cond 11(104) is false under live foot cursor (type 2 !== 1)');

  // Moving off door restores liveCursorType to 1
  session.game.liveCursorType = 1;
  assert.equal(session.evaluateCondition({ code: 1, operands: Uint8Array.from([1]), offset: 0 }, 3), true);
  assert.equal(session.evaluateCondition({ code: 11, operands: Uint8Array.from([104]), offset: 0 }, 3), true);

  // Verify app.js wires liveCursorType sync in rop2RunWorldOkDone
  const src = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(src, /session\.game\.liveCursorType\s*=\s*liveCursor\.type;/);

  if (!HAVE_ASSETS2) return;

  // Real boot execution of shipped scene-0 event1 acquire coin -> equip -> event13 consume -> cursor publication -> event14 acquires box 2
  const renderer = {
    ctx: {
      canvas: { width: 240, height: 400 },
      save() {}, restore() {}, beginPath() {}, stroke() {}, fill() {},
      fillRect() {}, clearRect() {}, rect() {}, arc() {}, closePath() {},
      drawImage() {}, fillText() {}, measureText() { return { width: 10 }; },
      setTransform() {}, resetTransform() {}, clip() {},
      createLinearGradient() { return { addColorStop() {} }; },
    },
    async loadImage(imgSrc) {
      return { __id: imgSrc, width: 10, height: 10, px: new Uint8ClampedArray(400) };
    },
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => JSON.parse(fs.readFileSync(path.join(ASSETS2, name), 'utf8')),
    href: 'http://localhost/?game=2',
    setStatus: () => {},
  });
  boot.enterScene(0);
  const s = boot.session;
  const drain = () => {
    for (let n = 0; n < 9000; n += 1) {
      if (s.wait === 'dialogue') s.advanceDialogue();
      else if (s.wait === 'popup') s.dismissPopup();
      else if (s.wait === 'select') s.respondSelect(0);
      else if (s.wait === null && s.funcQueue.length === 0) break;
      else s.tick();
    }
  };
  drain();
  boot.setRoomCursorGate(() => true);
  boot.setRoomCursor({ sceneId: 0, x: 100, y: 100, verb: 'init' });

  // 1. Shipped event 1 acquires coin 0
  s.dispatchEvent(1, 1);
  drain();
  assert.deepEqual(s.game.itemSlots, [0], 'coin 0 acquired via shipped event 1');

  // 2. Equip coin 0
  s.selectUseSlot(0);
  assert.equal(s.game.cursorType, 1, 'cursor armed to 1');
  assert.equal(s.game.liveCursorType, 1, 'live cursor is 1');
  assert.equal(boot.roomCursorVisual().type, 1, 'boot roomCursor visual type is 1');
  assert.equal(s.evaluateCondition({ code: 11, operands: Uint8Array.from([0]), offset: 0 }, 13), true,
    'cond 11 matches coin 0 when armed');

  // 3. Shipped event 13 consumes coin 0 via opcode 30 (removeItemRoP2 @0x3b078)
  s.dispatchEvent(2, 13);
  drain();
  assert.deepEqual(s.game.itemSlots, [], 'inventory empty after event 13 consumption');
  assert.equal(s.game.cursorType, 0, 'cursorType reset to 0');
  assert.equal(s.game.liveCursorType, 0, 'liveCursorType reset to 0');
  assert.equal(boot.roomCursorVisual().type, 0, 'visual type disarmed to 0 via production listener');
  assert.deepEqual(s.game.useData, [-1, -1, -1], 'useData cleared');

  // 4. Extract and run actual src/app.js first-draw rescan/publication block with real boot and production rop2WorldData
  const pubIdx = src.indexOf('function rop2PublishRoomCursor(nav, verb, extra = {}) {');
  assert.ok(pubIdx > 0, 'src/app.js contains rop2PublishRoomCursor');
  const pubEndMarker = '\n    function rop2PublishRoomCamera(';
  const pubSrc = src.slice(pubIdx, src.indexOf(pubEndMarker, pubIdx)).trim();

  const objIdx = src.indexOf('function rop2WorldObjects() {');
  assert.ok(objIdx > 0, 'src/app.js contains rop2WorldObjects');
  const dataEndMarker = '\n    /** Publish the +0x370 banner/camera gate state';
  const objAndDataSrc = src.slice(objIdx, src.indexOf(dataEndMarker, objIdx)).trim();

  const firstDrawIdx = src.indexOf('if (rop2FirstDrawPending && animSnap.wait === null');
  assert.ok(firstDrawIdx > 0, 'src/app.js contains firstDraw block');
  let firstDrawDepth = 0;
  let firstDrawEnd = -1;
  for (let i = firstDrawIdx; i < src.length; i += 1) {
    if (src[i] === '{') firstDrawDepth += 1;
    else if (src[i] === '}') {
      firstDrawDepth -= 1;
      if (firstDrawDepth === 0) { firstDrawEnd = i + 1; break; }
    }
  }
  const firstDrawSrc = src.slice(firstDrawIdx, firstDrawEnd).trim();

  const hostFactory = new Function(
    'rop2', 'cursorHandoffRescanRoP2', 'ROP2_EVENT_NONE', 'spriteResourceNames', 'parseSpriteRecord', 'rop2KeyLatch',
    `
    let rop2WorldAni = null;
    const rop2SpriteDefCache = new Map();
    ${pubSrc}
    ${objAndDataSrc}
    return {
      rop2PublishRoomCursor,
      rop2WorldObjects,
      rop2WorldData,
      runFirstDraw({ rop2FirstDrawPending, animSnap, rop2WorldNav, eventFrameDrained = false }) {
        ${firstDrawSrc}
        return { rop2FirstDrawPending, rop2WorldNav };
      },
    };
    `,
  );

  const host = hostFactory(boot, cursorHandoffRescanRoP2, ROP2_EVENT_NONE, spriteResourceNames, parseSpriteRecord,
    createRoP2KeyLatch());
  const productionWorldData = host.rop2WorldData();
  assert.equal(productionWorldData.objects.length, 5, 'production rop2WorldData in scene 0 contains 5 objects');

  let rop2FirstDrawPending = true;
  const rop2WorldNav = {
    mapId: 0,
    cursor: { x: 100, y: 100, edgeDir: ROP2_EDGE_NONE, eventId: ROP2_EVENT_NONE },
    hover: { latched: false, eventId: ROP2_EVENT_NONE, kind: 'none', index: -1 },
  };
  const animSnap = { wait: s.wait, queue: s.funcQueue };
  const firstDrawResult = host.runFirstDraw({ rop2FirstDrawPending, animSnap, rop2WorldNav });
  rop2FirstDrawPending = firstDrawResult.rop2FirstDrawPending;

  assert.equal(rop2FirstDrawPending, false, 'afterFirstDraw.pending is false');
  assert.equal(boot.roomCursorVisual().type, 0, 'visual remains inspect (0) after first-draw rescan');
  assert.equal(s.game.liveCursorType, 0, 'liveCursorType remains inspect (0)');
  assert.equal(s.game.cursorType, 0, 'cursorType remains inspect (0)');

  // 5. Dispatch shipped event 14 and assert inventory gains box 2
  s.dispatchEvent(1, 14);
  drain();
  assert.deepEqual(s.game.itemSlots, [2], 'afterEvent14.inventory gains box 2');

  // 6. Foot restoration under item consumption:
  // Equip item 5 while standing, then move onto open door (type 2, savedType 1)
  s.game.itemSlots = [5];
  s.selectUseSlot(0);
  assert.equal(boot.roomCursorVisual().type, 1, 'equipped item 5');

  s.game.doors[0].state = 1; // door unlocked
  boot.setRoomCursor({
    sceneId: 0,
    x: 65,
    y: 70,
    verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: 'door', index: 0 } },
    doors: s.game.doors,
  });
  assert.equal(boot.roomCursorVisual().type, 2, 'cursor becomes foot');
  assert.equal(boot.roomCursorVisual().savedType, 1, 'savedType is 1 under foot');
  assert.equal(s.game.liveCursorType, 2, 'liveCursorType is 2 under foot');

  // Event consumes item 5 while on foot
  s.execute({ id: 0 }, { opcode: 30, operands: [5], offset: 0 });
  assert.equal(boot.roomCursorVisual().type, 2, 'cursor remains foot while on door');
  assert.equal(boot.roomCursorVisual().savedType, 0, 'savedType reset from 1 to 0 under foot');
  assert.equal(s.game.liveCursorType, 2, 'liveCursorType remains 2 under foot');

  // Step off foot: cursorSetBefore restores savedType (0)
  boot.setRoomCursor({
    sceneId: 0,
    x: 100,
    y: 100,
    verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: {} },
    doors: s.game.doors,
  });
  assert.equal(boot.roomCursorVisual().type, 0, 'restores to inspect cursor (0), not stale item (1)');
  assert.equal(s.game.liveCursorType, 0, 'liveCursorType restored to 0');
});

test('S05-V03: GameFrame_KeyPressed / KeyReleased never clears _isDoubleClick once set', (t) => {
  if (BIN) {
    // GameFrame_KeyPressed @0x4350c..0x43518 sets _isDoubleClick = 1
    assert.equal(word(0x43518), 0xe5c10000, 'KeyPressed sets _isDoubleClick');
    // GameFrame_KeyReleased @0x45068 clears key, ctime, fast motion, but never _isDoubleClick
    assert.equal(word(0x4509c), 0x15c32000, 'KeyReleased clears fast motion byte');
    assert.equal(word(0x450a8), 0xe1c300f0, 'KeyReleased clears ctime strd');
  } else {
    t.diagnostic('guest ELF not present: word pins skipped');
  }

  const latch = createRoP2KeyLatch();
  // Up pressed at 1000ms
  rop2GameFrameKeyPressed(latch, -3, 1000);
  // Up released at 1020ms
  rop2GameFrameKeyReleased(latch);

  // Up pressed again at 1101ms (within 199ms window) -> doubleClick = true
  rop2GameFrameKeyPressed(latch, -3, 1101);
  assert.equal(latch.doubleClick, true, 'doubleClick armed by quick second press');

  // Released at 1110ms before frame processing
  rop2GameFrameKeyReleased(latch);
  assert.equal(latch.doubleClick, true, 'doubleClick survives KeyReleased (original bug)');

  // Different key (e.g. Right) pressed much later at 5000ms
  rop2GameFrameKeyPressed(latch, -4, 5000);
  assert.equal(latch.doubleClick, true, 'doubleClick survives different key press');

  // Consumed by rop2CursorMoveStep (dir: 0=UP, 1=DOWN, 2=LEFT, 3=RIGHT)
  const step = rop2CursorMoveStep(latch, 3, 5000);
  assert.equal(step.delta, 40, 'jumps 40px using stale doubleClick flag');
  assert.equal(step.motion?.act, 3, 'motion act 3 jump');
  assert.equal(latch.doubleClick, false, 'cleared once consumed');
});





