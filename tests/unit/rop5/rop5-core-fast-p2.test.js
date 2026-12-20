// Consolidated unit suite (2 source files): tests/unit/rop5/rop5-core-fast-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { DEFAULT_PACK, extractEntry } from '../../../scripts/rop5-pack.mjs';
import { rop5MinigameFormGeometry, rop5MontageFormGeometry } from '../../../src/packs/rop5/host/boot.js';
import { createRoP5Keypad, hitTestRoP5Keypad, pressRoP5Keypad, ROP5_KEYPAD_CANCEL_INTRO_TICKS, ROP5_KEYPAD_CHARS, ROP5_KEYPAD_DISPLAY, ROP5_KEYPAD_KEYS, ROP5_KEYPAD_SOUNDS, ROP5_KEYPAD_STATE, ROP5_KEYPAD_VERDICT_ANIM_TICKS, roP5KeypadDigitArt, roP5KeypadDone, roP5KeypadFx, roP5KeypadSurface, takeRoP5KeypadSounds, tickRoP5Keypad } from '../../../src/packs/rop5/core/minigames/keypad.js';
import { createRoP5Minigame, handleRoP5MinigameInput } from '../../../src/packs/rop5/core/minigames/minigame.js';
import { createRoP5Montage, ROP5_MONTAGE_CORRECT, ROP5_MONTAGE_PARTS, ROP5_MONTAGE_STATE, roP5MontageAction, roP5MontageControlAt, roP5MontageControls, roP5MontagePaintOps, roP5MontagePress, roP5MontageSurface, roP5MontageTick } from '../../../src/packs/rop5/core/minigames/montage.js';
import { ROP5_OPCODES } from '../../../src/packs/rop5/core/opcodes.js';
import { parseRoP5Script } from '../../../src/packs/rop5/core/script.js';
import { parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import { createRoP5Session, ROP5_VM_UNIMPLEMENTED, ROP5_VM_WAITS } from '../../../src/packs/rop5/core/vm.js';
import { paintRoP5Scene, planRoP5Scene } from '../../../src/packs/rop5/render/scene.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../../../src/packs/rop5/core/sprite-anim.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';
import { parseRoP5Forms } from '../../../src/packs/rop5/ui/forms.js';
import { roP5FormBlobIndex } from '../../../src/packs/rop5/ui/router.js';
import { loadGameui } from '../../fixtures/rop5-ui/regen.mjs';
import { mgU16, mgU32, minigameHost, readMinigameBytes } from '../../helpers/rop5-minigame-host.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop5-minigame-keypad.test.js ---
await __suiteDescribe("rop5-minigame-keypad", async () => {
/** P5-C33: op243 Keypad (form 40) — native-derived proofs.
 *
 * Native ground (libmyst.original.arm32, re-read for this batch):
 * install @0x11361e, Run @0x1648d4, SetKeypadParam @0x16476c, ctor
 * @0x163f8c, __ChangeState @0x164108, ForeLayer @0x16423c, BGLayer
 * @0x1642d0, KeyEnter @0x164374, KeyBack @0x16452c,
 * __ProcNumberKeyInput @0x1645c4 + char table @0x27d938, CancelBtn
 * @0x164320, Proc @0x163f74 (poll bl @0x110466). Shipped launchers are
 * decoded from the real script fixtures (tests/fixtures/rop5-script).
 *
 * Suite by name: `node --test tests/rop5-minigame-keypad.test.js`.
 * @module tests/rop5-minigame-keypad
 */

it('native keypad move-out hides the captured press; re-entry shows it and shipped code solves', async () => {
  const geometry = await rop5MinigameFormGeometry(readMinigameBytes, 40, { width: 960, height: 640 });
  const { play } = await minigameHost(243, [...mgU32(0), ...mgU16(1506), ...mgU16(1507)], { keypadGeometry: geometry, bankText: '9601' });
  let f;
  for (let n = 0; n < 20; n += 1) f = play.frame();
  const key = f.runner.keypad.keys.find((k) => k.key === '1').rect;
  f = play.frame([{ seq: 1, kind: 'touch', phase: 'press', x: key.x + 10, y: key.y + 10 }]);
  assert.equal(f.runner.keypad.pressed, '1');
  f = play.frame([{ seq: 2, kind: 'touch', phase: 'moved', x: 10, y: 10 }]);
  assert.equal(f.runner.keypad.pressed, null);
  f = play.frame([{ seq: 3, kind: 'touch', phase: 'moved', x: key.x + 10, y: key.y + 10 }]);
  assert.equal(f.runner.keypad.pressed, '1');
  f = play.frame([{ seq: 4, kind: 'touch', phase: 'release', x: 10, y: 10 }]);
  assert.equal(f.runner.keypad.cursor, 0);
  let seq = 5;
  for (const key of ['9', '6', '0', '1', 'enter']) {
    const r = f.runner.keypad.keys.find((k) => k.key === key).rect;
    f = play.frame([{ seq: seq++, kind: 'touch', phase: 'press', x: r.x + 1, y: r.y + 1 },
      { seq: seq++, kind: 'touch', phase: 'release', x: r.x + 1, y: r.y + 1 }]);
  }
  for (let n = 0; n < 100 && !play.status().events.includes('keypad:1506'); n += 1) f = play.frame();
  assert.ok(play.status().events.includes('keypad:1506'));
});


const here = path.dirname(fileURLToPath(__TESTS_URL));
const root = path.resolve(here, '..');

// ---- controller helpers ---------------------------------------------------
const toPlay = (st) => { // intro: fade 100 -> 0 over 10 ticks + 1 flip tick
  for (let i = 0; i < 11; i++) tickRoP5Keypad(st);
  assert.equal(st.state, ROP5_KEYPAD_STATE.PLAY);
  return st;
};
const finish = (st) => {
  for (let i = 0; i < 200 && !st.finished; i++) tickRoP5Keypad(st);
  assert.equal(st.finished, true);
  return st;
};
const pressAll = (st, keys) => { for (const k of keys) pressRoP5Keypad(st, k); };

describe('keypad controller (cMiniGame_Keypad bytes)', () => {
  it('ctor + SetKeypadParam: intro state, zeroed entry, sentinel result', () => {
    const st = createRoP5Keypad({ code: '9601', okScript: 27, failScript: 29 });
    assert.equal(st.state, ROP5_KEYPAD_STATE.INTRO); // ChangeState(3) @0x1647ac
    assert.equal(st.fade, 100); // [0x16c] @0x1641dc
    assert.equal(st.len, 4); // [0x138]
    assert.equal(st.cursor, 0); // [0x14f]
    assert.deepEqual(st.entered, [0, 0, 0, 0, 0, 0, 0]); // memset 7 @0x163fd4
    assert.equal(st.result, -1); // [0x13c] ctor sentinel @0x163fd6
    assert.equal(st.okScript, 27); // [0x140]
    assert.equal(st.failScript, 29); // [0x144]
  });

  it('intro fade gates input: keys dead until PLAY (touch layer hidden)', () => {
    const st = createRoP5Keypad({ code: '9601', okScript: 27, failScript: 29 });
    pressRoP5Keypad(st, '9');
    assert.equal(st.cursor, 0);
    assert.deepEqual(st.sounds, []);
    for (let i = 0; i < 10; i++) tickRoP5Keypad(st);
    assert.equal(st.state, ROP5_KEYPAD_STATE.INTRO); // one frame AT fade 0
    assert.equal(st.fade, 0);
    tickRoP5Keypad(st);
    assert.equal(st.state, ROP5_KEYPAD_STATE.PLAY); // @0x16426c
  });

  it('digit/star/sharp entry maps through the @0x27d938 table', () => {
    assert.equal(ROP5_KEYPAD_CHARS, '0123456789*#');
    const st = toPlay(createRoP5Keypad({ code: '391*', okScript: 45, failScript: 46 }));
    pressAll(st, ['3', '9', '1', '*']);
    assert.equal(st.cursor, 4);
    assert.deepEqual(st.entered.slice(0, 4), [0x33, 0x39, 0x31, 0x2a]);
    assert.deepEqual(takeRoP5KeypadSounds(st), [56, 56, 56, 56]); // @0x16465a
    // '#' (code 11 @0x164694) enters 0x23 on a fresh machine
    const st2 = toPlay(createRoP5Keypad({ code: '625#', okScript: 1, failScript: 2 }));
    pressRoP5Keypad(st2, '#');
    assert.equal(st2.entered[0], 0x23);
  });

  it('append stops at target length but the key sound still plays (@0x16460a)', () => {
    const st = toPlay(createRoP5Keypad({ code: '12', okScript: 1, failScript: 2 }));
    pressAll(st, ['1', '2', '3']);
    assert.equal(st.cursor, 2);
    assert.deepEqual(st.entered.slice(0, 3), [0x31, 0x32, 0]);
    assert.deepEqual(takeRoP5KeypadSounds(st), [56, 56, 56]);
  });

  it('Back erases one entered byte and zeroes it; at empty it only sounds', () => {
    const st = toPlay(createRoP5Keypad({ code: '9601', okScript: 27, failScript: 29 }));
    pressRoP5Keypad(st, 'back'); // cursor 0: ble @0x164562 skips the erase
    assert.equal(st.cursor, 0);
    pressAll(st, ['9', '6']);
    pressRoP5Keypad(st, 'back');
    assert.equal(st.cursor, 1);
    assert.equal(st.entered[1], 0); // @0x16459c
    assert.deepEqual(takeRoP5KeypadSounds(st), [56, 56, 56, 56]);
  });

  it('Enter success: byte-compare equal -> state 1, result=ok, sounds 56+57', () => {
    const st = toPlay(createRoP5Keypad({ code: '9601', okScript: 27, failScript: 29 }));
    pressAll(st, ['9', '6', '0', '1', 'enter']);
    assert.equal(st.state, ROP5_KEYPAD_STATE.SUCCESS);
    assert.equal(st.result, 27); // [0x13c]=[0x140] @0x164148
    assert.deepEqual(takeRoP5KeypadSounds(st), [56, 56, 56, 56, 56, 57]);
  });

  it('Enter fail: one wrong byte -> state 2, result=fail, sounds 56+58', () => {
    const st = toPlay(createRoP5Keypad({ code: '9601', okScript: 27, failScript: 29 }));
    pressAll(st, ['9', '6', '0', '2', 'enter']);
    assert.equal(st.state, ROP5_KEYPAD_STATE.FAIL);
    assert.equal(st.result, 29); // [0x13c]=[0x144] @0x164192
    assert.deepEqual(takeRoP5KeypadSounds(st), [56, 56, 56, 56, 56, 58]);
  });

  it('early Enter fails: compare ignores cursor, unentered slots are 0', () => {
    const st = toPlay(createRoP5Keypad({ code: '9601', okScript: 27, failScript: 29 }));
    pressAll(st, ['9', '6', 'enter']); // @0x1643b8 still compares 4 bytes
    assert.equal(st.state, ROP5_KEYPAD_STATE.FAIL);
    assert.equal(st.result, 29);
  });

  it('Cancel: result=fail straight to exit, sound 59 (@0x164340)', () => {
    const st = toPlay(createRoP5Keypad({ code: '9601', okScript: 27, failScript: 29 }));
    pressRoP5Keypad(st, 'cancel');
    assert.equal(st.state, ROP5_KEYPAD_STATE.EXIT);
    assert.equal(st.result, 29);
    assert.equal(st.fade, 0); // [0x16c]=0 @0x164204
    assert.deepEqual(takeRoP5KeypadSounds(st), [59]);
    finish(st);
  });

  it('verdict counter is gated by sprite-end, then holds 60 frames; exit fade 11 frames', () => {
    // BGLayer @0x1642d0: [0x16e] holds at 0 while BOTH static verdict
    // sprites are hidden (bit15, Show @0x19c372); the anim wrap +
    // OnSpriteEnd @0x1640b8 shows the static, then the counter runs.
    const st = toPlay(createRoP5Keypad({ code: '1', okScript: 5, failScript: 6 }));
    pressAll(st, ['1', 'enter']);
    takeRoP5KeypadSounds(st);
    assert.equal(st.verdictGateOpen, false);
    for (let i = 0; i < 10; i++) { // set457 data30 = 10 NextCut ticks
      tickRoP5Keypad(st);
      assert.equal(st.verdictFrames, 0, `counter held during anim tick ${i + 1}`);
      assert.equal(st.state, ROP5_KEYPAD_STATE.SUCCESS);
    }
    assert.equal(st.verdictGateOpen, true); // OnSpriteEnd landed on the wrap
    for (let i = 0; i < 59; i++) tickRoP5Keypad(st);
    assert.equal(st.verdictFrames, 59);
    assert.equal(st.state, ROP5_KEYPAD_STATE.SUCCESS); // cmp #0x3b not passed
    tickRoP5Keypad(st); // 60th counted [0x16e]++ -> ChangeState(4) @0x164314
    assert.equal(st.state, ROP5_KEYPAD_STATE.EXIT);
    assert.equal(roP5KeypadDone(st), false);
    for (let i = 0; i < 10; i++) tickRoP5Keypad(st);
    assert.equal(st.fade, 100);
    assert.equal(st.finished, false); // fire arm reads >99 BEFORE stepping
    tickRoP5Keypad(st);
    assert.equal(st.finished, true); // fire + close @0x16428e
    assert.equal(roP5KeypadDone(st), true); // Proc singleton-null @0x163f74
    assert.equal(st.result, 5);
  });

  it('only touch-type 3 acts; 1 shows, 2/4 hide the press overlay (@0x1a067e tbb)', () => {
    const st = toPlay(createRoP5Keypad({ code: '12', okScript: 1, failScript: 2 }));
    pressRoP5Keypad(st, '1', 1);
    assert.equal(st.pressed, '1'); // Show(1) @0x19c372
    assert.equal(st.cursor, 0);
    pressRoP5Keypad(st, '1', 2);
    assert.equal(st.pressed, null);
    pressRoP5Keypad(st, '1', 1);
    pressRoP5Keypad(st, '1', 4);
    assert.equal(st.pressed, null);
    assert.deepEqual(st.sounds, []);
    pressRoP5Keypad(st, '1', 1);
    pressRoP5Keypad(st, '1', 3);
    assert.equal(st.cursor, 1);
    assert.equal(st.pressed, null); // ACT arm hides first @0x1645f6
    assert.equal(ROP5_KEYPAD_SOUNDS.key, 56);
  });

  it('keys are dead after a verdict (touch layer hidden in states 1/2)', () => {
    const st = toPlay(createRoP5Keypad({ code: '1', okScript: 5, failScript: 6 }));
    pressAll(st, ['1', 'enter']);
    const cursor = st.cursor;
    pressAll(st, ['2', 'back', 'cancel']);
    assert.equal(st.cursor, cursor);
    assert.equal(st.state, ROP5_KEYPAD_STATE.SUCCESS);
  });

  it('surface: entered text, live keys in PLAY only, hit-test centres', () => {
    const st = toPlay(createRoP5Keypad({ code: '625*', okScript: 57, failScript: 58 }));
    pressAll(st, ['6', '2']);
    const surf = roP5KeypadSurface(st, { width: 960, height: 640 });
    assert.equal(surf.entered, '62');
    assert.equal(surf.cursor, 2);
    assert.equal(surf.keys.length, 15);
    assert.ok(surf.keys.every((k) => k.live));
    for (const k of surf.keys) {
      const cx = k.rect.x + (k.rect.w >> 1);
      const cy = k.rect.y + (k.rect.h >> 1);
      assert.equal(hitTestRoP5Keypad(surf, cx, cy), k.key, `centre of ${k.key}`);
    }
    // centred grid: Key1 authored (-185,-93) -> (480-185, 320-93)
    const k1 = surf.keys.find((k) => k.key === '1');
    assert.deepEqual(k1.rect, { x: 295, y: 227, w: 84, h: 71 });
    // Cancel is corner-anchored (S8=-128 -> x = 960 - 130)
    const cancel = surf.keys.find((k) => k.key === 'cancel');
    assert.deepEqual(cancel.rect, { x: 830, y: 0, w: 130, h: 130 });
    assert.equal(hitTestRoP5Keypad(surf, 479, 639), null);
  });

  it('rejects a non-string or wide-char code (bank bytes are single-byte)', () => {
    assert.throws(() => createRoP5Keypad({ code: 9601 }), /bad-keypad-code/);
    assert.throws(() => createRoP5Keypad({ code: '96\u00e901'.slice(0, 3) + '\u{1f600}' }), /bad-keypad-code/);
    assert.throws(() => pressRoP5Keypad(toPlay(createRoP5Keypad({ code: '1' })), 'x'), /bad-keypad-key/);
  });
});

describe('form-40 authored geometry == ROP5_KEYPAD_KEYS (staged gameui)', () => {
  it('touch panels reg 27..41 and the display panel match the form bytes', async () => {
    const { info, blobs } = await loadGameui();
    const form = parseRoP5Forms(info, blobs).forms[roP5FormBlobIndex(40)];
    assert.equal(form.formId, 40);
    const byReg = new Map(ROP5_KEYPAD_KEYS.map((k) => [k.reg, k]));
    for (const k of ROP5_KEYPAD_KEYS) {
      const node = form.regOrder[k.reg];
      assert.ok(node, `reg ${k.reg}`);
      assert.deepEqual([node.x, node.y, node.w, node.h], [...k.rect], `${k.key} rect`);
      assert.equal(node.tail.anchorMode, k.anchor === 'center' ? 68 : -128, `${k.key} anchor`);
    }
    assert.equal(byReg.size, 15);
    const display = form.regOrder[1];
    assert.deepEqual([display.x, display.y, display.w, display.h], [...ROP5_KEYPAD_DISPLAY.rect]);
    assert.equal(display.children.length, 6); // digit slots [0x154..]
    assert.ok(display.children.every((c) => c.w === ROP5_KEYPAD_DISPLAY.slotW));
  });
});

describe('shipped op243 launchers (real script fixtures)', () => {
  it('exactly 8 launchers; all direct-lane; codes/branches as authored', () => {
    const meta = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/rop5-script/streams.json'), 'utf8'));
    const bin = fs.readFileSync(path.join(root, 'tests/fixtures/rop5-script/streams.bin'));
    const found = [];
    meta.forEach((e, i) => {
      if (e.bank === null || e.bank === undefined) return;
      const stream = bin.subarray(e.streamOff, e.streamOff + e.streamLen);
      const parsed = parseRoP5Script(stream, { bank: e.bank, count: e.hdrB, chunkIndex: i });
      for (const b of parsed.blocks) {
        for (const cmd of b.cmds ?? b.commands ?? []) {
          if (cmd.op !== 243) continue;
          const [a0, a1, a2] = cmd.args.argv;
          found.push({
            block: b.id, at: cmd.at, flags: cmd.args.flags,
            text: a0.text, textError: a0.textError ? a0.textError.kind : null,
            ok: a1.raw, fail: a2.raw,
            indirect: cmd.args.argv.map((a) => a.indirect),
          });
        }
      }
    });
    assert.deepEqual(found, [
      { block: 7023, at: 2188, flags: 0, text: '9601', textError: null, ok: 27, fail: 29, indirect: [false, false, false] },
      // the chunk29 test block: wild u32@8=123456 (opcodes.js note) — dead
      // code, named textError, never a resolvable bank string.
      { block: 27041, at: 892, flags: 0, text: null, textError: 'text-oob', ok: 11, fail: 12, indirect: [false, false, false] },
      { block: 81033, at: 1864, flags: 0, text: '4157', textError: null, ok: 36, fail: 37, indirect: [false, false, false] },
      { block: 81034, at: 1912, flags: 0, text: '4157', textError: null, ok: 36, fail: 37, indirect: [false, false, false] },
      { block: 144043, at: 6056, flags: 0, text: '391*', textError: null, ok: 45, fail: 46, indirect: [false, false, false] },
      { block: 144044, at: 6132, flags: 0, text: '391*', textError: null, ok: 45, fail: 46, indirect: [false, false, false] },
      { block: 153054, at: 5280, flags: 0, text: '625*', textError: null, ok: 57, fail: 58, indirect: [false, false, false] },
      { block: 153055, at: 5408, flags: 0, text: '625*', textError: null, ok: 57, fail: 58, indirect: [false, false, false] },
    ]);
    // every resolvable shipped code is enterable on the 12-key table
    for (const f of found) {
      if (f.text === null) continue;
      assert.ok([...f.text].every((ch) => ROP5_KEYPAD_CHARS.includes(ch)), f.text);
      assert.ok(f.text.length <= 6, 'fits the 6 digit slots');
    }
  });
});

// ---- VM dispatch (synthetic chunk, the rop5-vm.test builder shape) -------
const WW = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4 };
const u16le = (v) => [v & 0xff, (v >> 8) & 0xff];
const u32le = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff];
const minFwd = (op) => {
  let m = 0;
  for (const [w, off] of (ROP5_OPCODES[op].av ?? [])) m = Math.max(m, off + WW[w] - 8);
  return m;
};
const buildChunk = (blocks) => {
  const out = [];
  const patches = [];
  let prevFwd = -1;
  const push = (op, arg, f4, f5, f6, argc, texts) => {
    const at = out.length;
    out.push(op & 0xff, (op >> 8) & 0xff, arg.length, prevFwd < 0 ? 0 : prevFwd, f4, f5, f6, argc, ...arg);
    for (const [k, t] of Object.entries(texts)) patches.push([at + 8 + Number(k), t]);
    prevFwd = arg.length;
  };
  for (const b of blocks) {
    push(1, u32le(b.id), 0, 0, 0, 1, {});
    for (const c of b.cmds) {
      const arg = [...(c.args ?? [])];
      while (arg.length < minFwd(c.op)) arg.push(0);
      push(c.op, arg, c.f4 ?? 0, c.f5 ?? 0, c.f6 ?? 0, c.argc ?? Math.max(0, ROP5_OPCODES[c.op].argc), c.texts ?? {});
    }
  }
  const bank = out.length;
  const enc = new TextEncoder();
  const seen = new Map();
  let bankLen = 0;
  for (const [, t] of patches) {
    if (!seen.has(t)) { seen.set(t, bankLen); bankLen += enc.encode(t).length + 1; }
  }
  if (bankLen === 0) bankLen = 1;
  const bytes = new Uint8Array(bank + bankLen);
  bytes.set(out, 0);
  for (const [t, off] of seen) bytes.set(enc.encode(t), bank + off);
  for (const [pos, t] of patches) bytes.set(u32le(seen.get(t)), pos);
  return { bytes, bank, count: blocks.length };
};
const patchArgs = (patches) => {
  let need = 0;
  for (const [off, w] of patches) need = Math.max(need, off + WW[w]);
  const a = new Array(need).fill(0);
  for (const [off, w, v] of patches) {
    const bs = w === 'u32' ? u32le(v) : u16le(v);
    if (WW[w] === 1) a[off] = v & 0xff;
    else for (let i = 0; i < bs.length; i++) a[off + i] = bs[i];
  }
  return a;
};
const stub = () => ({
  getMainCharacter: () => 0, setMainCharacter: () => 0,
  getSwitchCollData: () => 0, getSwitchClearChapter: () => 0,
  checkCursor: () => 0, isHaveItemIdx: () => 0, getSwitchExtra: () => 0,
  getSwitchEvent: () => 0, setSwitchEvent: () => 0,
  getSelectPrecheck: () => ({ a: 0, b: 0 }), isItemCursorState: () => false,
  getItemCursor: () => 0, readMgrByte: () => 0, getLoadingGuard: () => 1,
  isFormType1Open: () => false, isInquiryFormOpen: () => false,
  getSwitchGoalIdx: () => 0, getSwitchGoalShown: () => 0,
  setSwitchGoalShown: () => {}, getGoalRow: () => ({ withinRange: false, active: 1, startShown: -1 }),
  setSwitchGoalState: () => {}, getSwitchNetGuard: () => 0,
  startBigGoalIdx: () => {}, getTalkCharBefMotData: () => 0,
});
// Block ids ride chunk 3's range-table band (the rop5-vm sweep's 1501
// family); defOffset 1500 lands the relative 27/29 on 1527/1529.
const keypadChunk = () => buildChunk([
  {
    id: 1501,
    cmds: [
      { op: 243, args: patchArgs([[0, 'u32', 0], [4, 'u16', 27], [6, 'u16', 29]]), texts: { 0: '9601' } },
      { op: 2 },
    ],
  },
  // continuations park on a 30-frame delay so the takeover is observable
  // mid-run (an End-only block finishes inside the same drain).
  { id: 1527, cmds: [{ op: 125, args: patchArgs([[0, 'u32', 30]]) }, { op: 2 }] },
  { id: 1529, cmds: [{ op: 125, args: patchArgs([[0, 'u32', 30]]) }, { op: 2 }] },
]);
const smeta = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/rop5-script/streams.json'), 'utf8'));
const sbin = fs.readFileSync(path.join(root, 'tests/fixtures/rop5-script/streams.bin'));
const realChunk1 = () => {
  const e = smeta[1]; // chunk 1 (system blocks + range table) is required
  return { bytes: sbin.subarray(e.streamOff, e.streamOff + e.streamLen), bank: e.bank, count: e.hdrB };
};
const session = () => createRoP5Session({
  chunks: new Map([[1, realChunk1()], [3, keypadChunk()]]), gameState: stub(), rng: () => 0x12345678,
});

const drive = (s, from = 2000) => {
  let st = null;
  for (let i = 0; i < 16; i++) {
    st = s.tick(from + i * 16);
    if (st.state === 'done') break;
  }
  return st;
};

describe('VM op243 dispatch + park + exit fire', () => {
  it('op243 is implemented and the keypad wait verb is published', () => {
    assert.equal(ROP5_VM_UNIMPLEMENTED[243], undefined);
    assert.equal(ROP5_VM_WAITS['minigame-keypad'], 'resolveMinigameKeypad');
  });

  it('installs, publishes S01 params, parks keypad, fires via resolveMinigameKeypad', () => {
    const s = session();
    s.fireBlock(1501);
    const st1 = s.tick(1000);
    assert.equal(st1.state, 'busy');
    assert.deepEqual(st1.waits, ['minigame-keypad']);
    assert.deepEqual(
      s.takeEvents().filter((e) => e.k === 'minigame' && e.op === 243).map((e) => [e.op, e.formId, e.params.text, e.params.p1, e.params.p2]),
      [[243, 40, '9601', 27, 29]],
    );
    const st2 = s.tick(1016);
    assert.equal(st2.state, 'busy'); // Proc: singleton still exists
    s.loadDefOffset(1500, false);
    s.resolveMinigameKeypad(27); // exit fire RunEventScript(27 + 1500) @0x1642a4
    const st3 = s.tick(3000);
    assert.equal(st3.block, 1527); // the fired continuation took over
    assert.deepEqual(st3.waits, ['delay-frames']);
    assert.ok(!s.waits().includes('minigame-keypad'), 'form closed');
  });

  it('resolveMinigameKeypad with -1 / no id releases without firing (ctor sentinel)', () => {
    const s = session();
    s.fireBlock(1501);
    s.tick(1000);
    s.resolveMinigameKeypad(-1); // @0x164292 blt: no RunEventScript
    assert.equal(drive(s).state, 'done');
    assert.equal(s.state().finishedBlock, 1501); // nothing fired: launcher finished itself
    const s2 = session();
    s2.fireBlock(1501);
    s2.tick(1000);
    s2.resolveMinigameKeypad();
    assert.equal(s2.tick(1016).state, 'done');
  });

  it('fail branch fires failScript + defOffset', () => {
    const s = session();
    s.fireBlock(1501);
    s.tick(1000);
    s.loadDefOffset(1500, false);
    s.resolveMinigameKeypad(29);
    const st = s.tick(3000);
    assert.equal(st.block, 1529);
    assert.deepEqual(st.waits, ['delay-frames']);
  });
});

// ---- audit fixes: paint, sprite-end gate inputs, adapter latch -----------
const loadSet = (setNo) => {
  const bytes = fs.readFileSync(path.join(root, `public/assets5/blobs/sprite.png/1_${setNo}.bin`));
  return parseRoP5SpriteSet(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), setNo, undefined);
};
const loadTablesP = async () => {
  const { data } = await extractEntry(DEFAULT_PACK, 'xlsx.png');
  return parseRoP5Tables(new Uint8Array(data.buffer, data.byteOffset, data.length));
};

describe('keypad paint (audit A-01) + anim constants (A-03)', () => {
  it('digit art resolves from SET_40 exactly as __SetDigitSprite reads it', async () => {
    const art = roP5KeypadDigitArt(await loadTablesP());
    assert.deepEqual(art, {
      set: 457, empty: 17, cursor: 16,
      byCode: [28, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 29],
    });
    assert.equal(roP5KeypadDigitArt(null), null);
  });

  it('authored anim tick constants equal the staged sprite data', () => {
    const ticks = (set, i) => set.spriteDatas[i].cuts.reduce((a, c) => a + c.duration + 1, 0);
    const s457 = loadSet(457);
    assert.equal(ticks(s457, 30), ROP5_KEYPAD_VERDICT_ANIM_TICKS);
    assert.equal(ticks(s457, 32), ROP5_KEYPAD_VERDICT_ANIM_TICKS);
    assert.equal(ticks(loadSet(263), 1), ROP5_KEYPAD_CANCEL_INTRO_TICKS);
  });

  it('fx plan paints dim, plates, entered digits, press overlay, cancel, fade', async () => {
    const tables = await loadTablesP();
    const sets = { 457: loadSet(457), 263: loadSet(263) };
    const cutIdxOf = (setNo, dataIdx, elapsed) => {
      const d = sets[setNo]?.spriteDatas?.[dataIdx];
      if (!d) return 0;
      let anim = freshRoP5Anim(dataIdx);
      for (let i = 0; i < elapsed; i++) anim = describeRoP5NextCut(d, anim).state;
      return anim.cutIdx;
    };
    const st = toPlay(createRoP5Keypad({ code: '391*', okScript: 45, failScript: 46 }));
    pressAll(st, ['3', '9']);
    pressRoP5Keypad(st, '1', 1); // overlay for '1' while held
    const surf = roP5KeypadSurface(st, { width: 960, height: 640 });
    const fx = roP5KeypadFx(surf, { tables, cutIdxOf, width: 960, height: 640 });
    assert.equal(fx[0].kind, 'rect');
    assert.equal(fx[0].el.alpha, 0.5); // FillFullAlphaRect(0,0,0,50) @0x1642d2
    const sprites = fx.filter((o) => o.kind === 'sprite').map((o) => [o.sprite.setNo, o.sprite.dataIdx]);
    assert.deepEqual(sprites, [
      [457, 0], // plate under
      [457, 20], [457, 26], [457, 16], [457, 17], // '3','9',cursor,empty
      [457, 2], // press overlay Key1
      [457, 34], [457, 1], // plates over
      [263, 0], // cancel static (intro done by PLAY)
    ]);
    // digit xs: centred 37px pitch in the 222-wide number area @0x163e6c
    const digitOps = fx.filter((o) => o.kind === 'sprite').slice(1, 5);
    assert.deepEqual(digitOps.map((o) => o.x), [362 + 37, 362 + 74, 362 + 111, 362 + 148]);
    assert.ok(fx.every((o) => o.stage === 'uiOverlay'));
    // verdict frame: anim before sprite-end, static after, no digits
    pressAll(st, ['1', '*', 'enter']);
    const vfx = roP5KeypadFx(roP5KeypadSurface(st), { tables, cutIdxOf });
    assert.ok(vfx.some((o) => o.sprite?.dataIdx === 30), 'success anim paints');
    assert.ok(!vfx.some((o) => o.sprite?.dataIdx === 20), 'number area hidden in verdict');
    for (let i = 0; i < 11; i++) tickRoP5Keypad(st);
    const vfx2 = roP5KeypadFx(roP5KeypadSurface(st), { tables, cutIdxOf });
    assert.ok(vfx2.some((o) => o.sprite?.dataIdx === 31), 'static sprite after sprite-end');
    // scene plan forwards the ops and the painter draws them numerically
    const view = {
      viewW: 960, viewH: 640, state1: true, clear: { color: 0xff000000 }, fx,
    };
    const plan = planRoP5Scene(view);
    const uiOps = plan.ops.filter((o) => o.stage === 'uiOverlay');
    assert.equal(uiOps.length, fx.length);
    const calls = [];
    const ctx = {
      calls, fillStyle: null, strokeStyle: null, lineWidth: 1, globalAlpha: 1, font: '', textBaseline: 'alphabetic',
      save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, beginPath() {}, rect() {}, clip() {},
      fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h, this.globalAlpha]); },
      drawImage(...a) { calls.push(['drawImage', ...a]); },
      fillText() {}, strokeText() {}, measureText: () => ({ width: 0 }),
    };
    const assets = {
      measure: () => 0,
      imageAt: () => null,
      spriteSet: (n) => sets[n] ?? null,
      spriteImage: () => ({}),
      imageSize: () => ({ w: 64, h: 64 }),
    };
    const painted = paintRoP5Scene(ctx, plan, assets);
    assert.ok(painted >= fx.length, `painted ${painted}`);
    assert.ok(calls.some((c) => c[0] === 'fillRect' && c[5] === 0.5), 'dim fill painted');
    assert.ok(calls.filter((c) => c[0] === 'drawImage').length >= 8, 'sprite parts painted');
  });

  it('adapter latches the ChangeState verdict (sentinel ok stays success)', () => {
    const game = createRoP5Minigame('keypad', { code: '1', okScript: -1, failScript: -1 });
    for (let i = 0; i < 11; i++) handleRoP5MinigameInput(game, { tick: true });
    handleRoP5MinigameInput(game, { digit: 1 });
    handleRoP5MinigameInput(game, { key: 'enter' });
    assert.equal(game.status, 'success');
    for (let i = 0; i < 200 && !game.keypad.finished; i++) handleRoP5MinigameInput(game, { tick: true });
    assert.equal(game.keypad.finished, true);
    assert.equal(game.status, 'success'); // -1 result must NOT flip (audit muse A-02)
    const cx = createRoP5Minigame('keypad', { code: '1', okScript: -1, failScript: -1 });
    for (let i = 0; i < 11; i++) handleRoP5MinigameInput(cx, { tick: true });
    handleRoP5MinigameInput(cx, { key: 'cancel' });
    for (let i = 0; i < 200 && !cx.keypad.finished; i++) handleRoP5MinigameInput(cx, { tick: true });
    assert.equal(cx.status, 'fail');
  });
});
});

// --- tests/rop5-minigame-montage.test.js ---
await __suiteDescribe("rop5-minigame-montage", async () => {
/**
 * P5-C07 (G-MG-1): form-39 Montage controller + op241 dispatch.
 *
 * Native expectations are read from libmyst.original.arm32 this batch:
 * - Run @0x1672c4 (form 39 @0x1672d8) + SetMontageParam @0x165e48
 *   ([0x274]=p1, [0x270]=-1, [0x278]=p2, [0x27c]=p3).
 * - Correct vector at .rodata 0x27d9ad = 00 04 03 00 01 (memcmp
 *   @0x167156 in the AcceptionDlg Yes handler @0x1670f0, state==2).
 * - Selector counts face/hair/eye/nose/mouth = 3/6/5/4/4
 *   (@0x166c48/@0x166b8c/@0x166acc/@0x166a0c/@0x166948), wrap in
 *   __ChangeMotagePart @0x1668a0, step sound 51; OK 53 / Cancel 52 /
 *   Testimony 49 / Yes 54 / No 55; leaving edit state 0 plays 48.
 * - Shipped launcher block 131003 carries (11, 11, 12): Yes match OR
 *   mismatch fires 11, cancel-confirm fires 12.
 */


const PARAMS = { match: 11, mismatch: 11, cancel: 12 }; // block 131003

function opened(params = PARAMS) {
  // Native entry is immediate (OnConstruct -> state 1, no fade): the
  // helper just builds the form.
  return createRoP5Montage(params);
}
const act = (v, action) => roP5MontageAction(v, action).state;
const sounds = (v, action) => roP5MontageAction(v, action).sounds;
function closed(v) {
  let out = v;
  for (let i = 0; i < 12 && !out.finished; i += 1) out = roP5MontageTick(out);
  return out;
}

describe('montage controller (form 39, native-derived)', () => {
  it('selector counts and correct vector match the native bytes', () => {
    assert.deepEqual(ROP5_MONTAGE_PARTS.map((p) => [p.id, p.count]), [
      ['face', 3], ['hair', 6], ['eye', 5], ['nose', 4], ['mouth', 4],
    ]);
    assert.deepEqual([...ROP5_MONTAGE_CORRECT], [0, 4, 3, 0, 1]); // @0x27d9ad
    const v = createRoP5Montage(PARAMS);
    assert.equal(v.form, 39); // @0x1672d8
    assert.deepEqual(v.picks, [-1, -1, -1, -1, -1]); // ctor @0x165af4
    assert.equal(v.result, -1); // SetMontageParam @0x165e52
  });

  it('opens directly in INTRO (OnConstruct @0x16688e; state 5 unreachable)', () => {
    // Ctor seeds (@0x165ae4/0x165b08/0c) + tail ChangeState(1): alpha 0,
    // prev -1, interactive from the first frame. All 9 ChangeState call
    // sites pass 1/4/2/3/prev/6/0 — none passes 5, so there is NO
    // opening fade (the earlier 11-frame entry was invented; audit A-01).
    const v = createRoP5Montage(PARAMS);
    assert.equal(v.state, ROP5_MONTAGE_STATE.INTRO);
    assert.equal(v.prev, -1);
    assert.equal(v.alpha, 0);
    const r = roP5MontageAction(v, { type: 'part', part: 0, dir: 1 });
    assert.deepEqual(r.sounds, [51], 'first-frame part step accepted (sound 51)');
    assert.equal(r.state.picks[0], 0);
  });

  it('close fade runs exactly 11 ticks from alpha 0 (entry @0x166238)', () => {
    let v = opened();
    v = act(v, { type: 'ok' });
    v = act(v, { type: 'yes' });
    assert.equal(v.state, ROP5_MONTAGE_STATE.CLOSE_FADE);
    assert.equal(v.alpha, 0, 'entering 6 seeds alpha 0');
    let ticks = 0;
    while (!v.finished && ticks < 20) { v = roP5MontageTick(v); ticks += 1; }
    assert.equal(ticks, 11); // 0->100 by 10s, fire on the 11th (@0x1662aa)
    assert.equal(v.fired, 11);
  });

  it('part steps wrap both ways; the first step clamps unset picks to 0', () => {
    let v = opened();
    // Right from unset (-1) lands on 0 (@0x1668a0 next leg).
    let r = roP5MontageAction(v, { type: 'part', part: 1, dir: 1 });
    assert.deepEqual(r.sounds, [51]); // step sound @0x166b9e (0x33)
    v = r.state;
    assert.equal(v.state, ROP5_MONTAGE_STATE.EDIT); // 1 -> 0 on first change
    assert.deepEqual(v.picks, [0, 0, 0, 0, 0]); // clamp @0x1661c0
    // Left from 0 wraps to count-1; right from count-1 wraps to 0.
    v = act(v, { type: 'part', part: 0, dir: 0 });
    assert.equal(v.picks[0], 2); // face count 3 -> last index 2
    v = act(v, { type: 'part', part: 0, dir: 1 });
    assert.equal(v.picks[0], 0);
    // Hair (count 6): walk to the last, then wrap.
    for (let i = 0; i < 5; i += 1) v = act(v, { type: 'part', part: 1, dir: 1 });
    assert.equal(v.picks[1], 5);
    v = act(v, { type: 'part', part: 1, dir: 1 });
    assert.equal(v.picks[1], 0);
  });

  it('left from the untouched board wraps to the last variant', () => {
    // In INTRO (no clamp yet) a left step reads pick -1 -> count-1, then
    // entering EDIT clamps the OTHER unset picks (@0x1668a0 + @0x1661c0).
    const v = act(opened(), { type: 'part', part: 4, dir: 0 });
    assert.equal(v.picks[4], 3); // mouth count 4 -> index 3
    assert.deepEqual(v.picks.slice(0, 4), [0, 0, 0, 0]);
  });

  it('OK then Yes with the correct board fires the match script (sound 54)', () => {
    let v = opened();
    v = act(v, { type: 'part', part: 0, dir: 1 }); // clamp -> [0,0,0,0,0]
    for (let i = 0; i < 4; i += 1) v = act(v, { type: 'part', part: 1, dir: 1 }); // hair 4
    for (let i = 0; i < 3; i += 1) v = act(v, { type: 'part', part: 2, dir: 1 }); // eye 3
    v = act(v, { type: 'part', part: 4, dir: 1 }); // mouth 1
    assert.deepEqual(v.picks, [...ROP5_MONTAGE_CORRECT]);
    assert.deepEqual(sounds(v, { type: 'ok' }), [48, 53]); // leave-edit + OKBtn
    v = act(v, { type: 'ok' });
    assert.equal(v.state, ROP5_MONTAGE_STATE.ACCEPT_OK);
    assert.deepEqual(sounds(v, { type: 'yes' }), [54]);
    v = closed(act(v, { type: 'yes' }));
    assert.equal(v.finished, true);
    assert.equal(v.result, 11);
    assert.equal(v.fired, 11); // match leg [0x274]
  });

  it('OK then Yes with a wrong board fires the mismatch script', () => {
    const v0 = createRoP5Montage({ match: 21, mismatch: 22, cancel: 23 });
    let v = v0;
    for (let i = 0; i < 11 && v.state === ROP5_MONTAGE_STATE.OPEN_FADE; i += 1) v = roP5MontageTick(v);
    v = act(v, { type: 'ok' }); // untouched board: picks still -1 (no clamp leg ran)
    v = closed(act(v, { type: 'yes' }));
    assert.equal(v.fired, 22); // memcmp vs 00 04 03 00 01 fails -> [0x278]
    // With shipped (11,11,12) both Yes legs agree:
    let s = opened();
    s = act(s, { type: 'ok' });
    s = closed(act(s, { type: 'yes' }));
    assert.equal(s.fired, 11);
  });

  it('Cancel then Yes fires the cancel script; No returns to editing', () => {
    let v = opened();
    v = act(v, { type: 'part', part: 0, dir: 1 }); // -> EDIT (state 0)
    assert.deepEqual(sounds(v, { type: 'cancel' }), [48, 52]); // leave-edit + CancelBtn
    v = act(v, { type: 'cancel' });
    assert.equal(v.state, ROP5_MONTAGE_STATE.ACCEPT_CANCEL);
    assert.deepEqual(sounds(v, { type: 'no' }), [55]);
    v = act(v, { type: 'no' });
    assert.equal(v.state, ROP5_MONTAGE_STATE.EDIT); // back to prev [0x266]
    assert.equal(v.finished, false);
    assert.equal(v.result, -1);
    v = act(v, { type: 'cancel' });
    v = closed(act(v, { type: 'yes' })); // state!=2 leg -> [0x27c]
    assert.equal(v.fired, 12);
  });

  it('No after OK keeps the board and verdicts nothing', () => {
    let v = opened();
    v = act(v, { type: 'part', part: 1, dir: 1 });
    v = act(v, { type: 'ok' });
    v = act(v, { type: 'no' });
    assert.equal(v.state, ROP5_MONTAGE_STATE.EDIT);
    assert.equal(v.result, -1);
    assert.equal(v.finished, false);
  });

  it('testimony opens and its Check (sound 50) returns to the previous state', () => {
    let v = opened();
    assert.deepEqual(sounds(v, { type: 'testimony' }), [49]); // from INTRO: no leave-edit leg
    v = act(v, { type: 'testimony' });
    assert.equal(v.state, ROP5_MONTAGE_STATE.TESTIMONY);
    assert.deepEqual(sounds(v, { type: 'testimony-check' }), [50]); // 0x32 @0x16612c
    v = act(v, { type: 'testimony-check' });
    assert.equal(v.state, ROP5_MONTAGE_STATE.INTRO);
  });

  it('paint ops draw the board on the hit-test rects (port presentation)', async () => {
    const { roP5MontagePaintOps } = await import("../../../src/packs/rop5/core/minigames/montage.js");
    const { planRoP5Scene, paintRoP5Scene } = await import("../../../src/packs/rop5/render/scene.js");
    const v = opened();
    const ops = roP5MontagePaintOps(v, 960, 640);
    assert.ok(ops.length >= 20, `board cells + buttons painted (${ops.length} ops)`);
    assert.ok(ops.every((o) => o.kind === 'rect' && o.stage === 'uiOverlay'));
    const ok = roP5MontageSurface(v, 960, 640).controls.find((c) => c.id === 'ok');
    assert.ok(ops.some((o) => o.el.box.x === ok.rect.x && o.el.box.y === ok.rect.y
      && o.el.box.w === ok.rect.w && o.el.box.h === ok.rect.h), 'paint box == hit rect (ok)');
    // Through the real scene painter with a recording ctx: pixels land.
    const plan = planRoP5Scene({ viewW: 960, viewH: 640, fx: ops });
    const fills = [];
    const ctx = {
      fillStyle: '', globalAlpha: 1,
      fillRect: (x, y, w, h) => fills.push([x, y, w, h]),
      save() {}, restore() {}, translate() {},
    };
    const assets = { imageAt: () => null, measure: () => ({ w: 0 }) };
    const painted = paintRoP5Scene(ctx, plan, assets);
    assert.ok(painted >= 20 && fills.length >= 20, `painted ${painted} rects`);
    // Accept dialog paints its Yes/No boxes too.
    const dlg = act(v, { type: 'ok' });
    const dops = roP5MontagePaintOps(dlg, 960, 640);
    const yes = roP5MontageSurface(dlg, 960, 640).controls.find((c) => c.id === 'yes');
    assert.ok(dops.some((o) => o.el.box.x === yes.rect.x && o.el.box.y === yes.rect.y), 'yes box painted');
  });

  it('controls follow the state; hit test reads the live surface', () => {
    const v = opened();
    const surf = roP5MontageSurface(v, 960, 640);
    assert.deepEqual(surf.counts, [3, 6, 5, 4, 4]);
    assert.ok(surf.controls.some((c) => c.id === 'ok'));
    assert.equal(roP5MontageControlAt(v, 800, 568, 960, 640)?.id, 'ok');
    assert.equal(roP5MontageControlAt(v, 10, 10, 960, 640), null);
    const dlg = act(v, { type: 'ok' });
    assert.deepEqual(roP5MontageSurface(dlg, 960, 640).controls.map((c) => c.id), ['yes', 'no']);
  });

  it('actions outside their state are silent no-ops, never verdicts', () => {
    const v = opened();
    const r = roP5MontageAction(v, { type: 'yes' }); // no dialog open
    assert.equal(r.state, v);
    assert.deepEqual(r.sounds, []);
    assert.equal(v.finished, false);
  });
});

/* ---- VM dispatch (synthetic chunk, the rop5-vm.test builder shape) ---- */
const here = path.dirname(fileURLToPath(__TESTS_URL));
const fix = path.join(here, 'fixtures', 'rop5-vm');
const smeta = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'rop5-script', 'streams.json'), 'utf8'));
const sbin = fs.readFileSync(path.join(here, 'fixtures', 'rop5-script', 'streams.bin'));
const realChunk = (i) => {
  const e = smeta[i];
  return { bytes: sbin.subarray(e.streamOff, e.streamOff + e.streamLen), bank: e.bank, count: e.hdrB };
};
const WW = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4 };
const u16le = (v) => [v & 0xff, (v >> 8) & 0xff];
const u32le = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff];
const patchArgs = (patches, len = 0) => {
  let need = len;
  for (const [off, w] of patches) need = Math.max(need, off + WW[w]);
  const a = new Array(need).fill(0);
  for (const [off, w, v] of patches) {
    const bs = w === 'u32' ? u32le(v) : u16le(v);
    if (WW[w] === 1) a[off] = v & 0xff;
    else for (let i = 0; i < bs.length; i += 1) a[off + i] = bs[i];
  }
  return a;
};
const buildChunk = (blocks) => {
  const out = [];
  let prevFwd = -1;
  const push = (op, arg, f4, f5, f6, argc) => {
    const fwd = arg.length;
    const bwd = prevFwd < 0 ? 0 : prevFwd;
    out.push(op & 0xff, (op >> 8) & 0xff, fwd, bwd, f4, f5, f6, argc, ...arg);
    prevFwd = fwd;
  };
  for (const b of blocks) {
    push(1, u32le(b.id), 0, 0, 0, 1);
    for (const c of b.cmds) {
      const arg = [...(c.args ?? [])];
      const row = ROP5_OPCODES[c.op];
      const minFwd = Math.max(0, ...(row.av ?? []).map(([w, off]) => off + WW[w] - 8));
      while (arg.length < minFwd) arg.push(0);
      push(c.op, arg, c.f4 ?? 0, c.f5 ?? 0, c.f6 ?? 0, Math.max(0, row.argc));
    }
  }
  const bank = out.length;
  const bytes = new Uint8Array(bank + 1);
  bytes.set(out, 0);
  return { bytes, bank, count: blocks.length };
};
const stub = () => ({
  getMainCharacter: () => 0, setMainCharacter: () => 0, getSwitchCollData: () => 0,
  getSwitchClearChapter: () => 0, checkCursor: () => 0, isHaveItemIdx: () => 0,
  getSwitchExtra: () => 0, getSwitchEvent: () => 0, setSwitchEvent: () => 0,
  getSelectPrecheck: () => ({ a: 0, b: 0 }), isItemCursorState: () => false,
  getItemCursor: () => 0, readMgrByte: () => 0, getLoadingGuard: () => 1,
  isFormType1Open: () => false, isInquiryFormOpen: () => false,
  getSwitchGoalIdx: () => 0, getSwitchGoalShown: () => 0, setSwitchGoalShown: () => {},
  getGoalRow: () => ({ withinRange: false, active: 1, startShown: -1 }),
  setSwitchGoalState: () => {}, getSwitchNetGuard: () => 0, startBigGoalIdx: () => {},
  getTalkCharBefMotData: () => 0,
});

describe('op241 VM dispatch (P5-C07)', () => {
  it('is dispatched, parks on minigame-montage, and fires via resolveMinigameMontage', () => {
    assert.ok(!ROP5_VM_UNIMPLEMENTED[241]);
    assert.equal(ROP5_VM_WAITS['minigame-montage'], 'resolveMinigameMontage');
    void fs; void fix;
    const chunk3 = buildChunk([{
      id: 1611,
      cmds: [
        { op: 241, args: patchArgs([[0, 'u32', 11], [4, 'u16', 11], [6, 'u16', 12]]) },
        { op: 2 },
      ],
    }, { id: 1711, cmds: [{ op: 125, args: patchArgs([[0, 'u32', 30]]) }, { op: 26 }] }]);
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, chunk3]]),
      gameState: stub(),
      rng: () => 0,
    });
    s.fireBlock(1611);
    const t = s.tick(1000);
    assert.equal(t.state, 'busy');
    assert.deepEqual(s.waits(), ['minigame-montage']); // Montage::Proc @0x165a8c
    const evs = s.takeEvents().filter((e) => e.k === 'minigame' && e.op === 241);
    assert.deepEqual(evs.map((e) => [e.formId, e.params.p0, e.params.p1, e.params.p2]), [[39, 11, 11, 12]]);
    s.loadDefOffset(1700, true);
    s.resolveMinigameMontage(11); // close fade fired [0x270] = 11
    let done;
    for (let i = 0; i < 8; i += 1) {
      done = s.tick(1016 + i * 16);
      if (done.waits.includes('delay-frames')) break;
    }
    assert.equal(done.state, 'busy');
    assert.equal(done.block, 1711, 'the locked band still adds; the result fires once');
    assert.deepEqual(done.waits, ['delay-frames'], 'minigame wait was released');
    for (let i = 0; i < 40; i += 1) {
      done = s.tick(1200 + i * 16);
      if (done.state === 'done') break;
    }
    assert.equal(done.state, 'done', 'result and launcher both finish');
  });

  it('a bare release fires nothing (negative-result skip @0x1662b4)', () => {
    const chunk3 = buildChunk([{
      id: 1611,
      cmds: [
        { op: 241, args: patchArgs([[0, 'u32', 11], [4, 'u16', 11], [6, 'u16', 12]]) },
        { op: 2 },
      ],
    }]);
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, chunk3]]),
      gameState: stub(),
      rng: () => 0,
    });
    s.fireBlock(1611);
    s.tick(1000);
    s.resolveMinigameMontage(null);
    assert.equal(s.tick(1016).state, 'done');
    assert.equal(s.state().finishedBlock, 1611, 'bare release finishes only the launcher');
  });
});

describe('play loop: block 131003 montage scene return', () => {
  it('fires block 131011 with the authored band, lock on or off (audit A-02/A-05)', async () => {
    const { buildDeps, driveBlock } = await import("../../fixtures/rop5-vm/regen-seams.mjs");
    const deps = await buildDeps();
    // Native: RunEventScript(11) adds band 131000 -> 131011 whether the
    // definition lock is set or not (@0x150f02-10; the lock @+0x24 gates
    // only the offset write). Seed the authored band both ways: the
    // continuation must be the chapter-2 return, never global block 11.
    for (const locked of [false, true]) {
      const r = driveBlock(deps, 131003, 1600, { offset: 131000, locked });
      assert.equal(r.result, 'done', `locked=${locked}: ${JSON.stringify(r)}`);
      assert.ok((r.answered?.montage ?? 0) >= 2, `montage taps: ${JSON.stringify(r.answered)}`);
      // The seeded walk runs the 131011 chain (502-frame scale per the
      // audit oracle), far beyond the 231-frame global-block-11 walk.
      assert.ok(r.frames > 300, `locked=${locked} frames=${r.frames} (131011 chain, not block 11)`);
    }
    // The census fixture certifies the same seeded record.
    const seams = JSON.parse(fs.readFileSync(path.join(fix, 'seams.json'), 'utf8'));
    const rec = seams.records.find((x) => x.block === 131003);
    assert.equal(rec.result, 'done');
    assert.equal(rec.seeded, 131000, 'census drove 131003 with its owner band');
    assert.equal(rec.seedFrom, 'montage-band');
  }, 120_000);
});

describe('mounted form-39 geometry (audit A-MON-1/2/3)', () => {
  const tables = parseRoP5Tables(readMinigameBytes('blobs/xlsx.png/container.bin'));
  const geoOf = () => rop5MontageFormGeometry(readMinigameBytes, tables, { width: 960, height: 640 });
  const ticks = (v, n) => { let o = v; for (let i = 0; i < n; i += 1) o = roP5MontageTick(o); return o; };
  const ctlIds = (v) => roP5MontageControls(v, 960, 640).map((c) => c.id);

  it('host geometry carries the SET_40 portrait lanes and SET_39 texts', async () => {
    const geo = await geoOf();
    // Ctor CreateSprite lanes (SET_40 +0x4f8 set, data @+0x4fe step 4).
    assert.equal(geo.portraitSet, 456);
    assert.deepEqual([...geo.portrait.face], [6, 7, 8]);
    assert.deepEqual([...geo.portrait.hairBack], [0, 1, 2, 3, 4, 5]);
    assert.deepEqual([...geo.portrait.hairFront], [22, 23, 24, 25, 26, 27]);
    assert.deepEqual([...geo.portrait.eye], [13, 14, 15, 16, 17]);
    assert.deepEqual([...geo.portrait.nose], [18, 19, 20, 21]);
    assert.deepEqual([...geo.portrait.mouth], [9, 10, 11, 12]);
    assert.deepEqual({ ...geo.change }, { set: 455, data: 19 }); // +0x56c/+0x56e
    assert.deepEqual([...geo.texts.parts], ['얼굴형', '머리형', '눈', '코', '입']);
    assert.equal(geo.texts.yes, '예'); // SET_39 +0xb0 (YesBtnText @0x166d94)
    assert.equal(geo.texts.no, '아니오'); // +0xb4 (NoBtnText @0x166d64)
    assert.equal(geo.texts.body.length, 7); // @0x1656b9 draws +0x170..+0x188
    assert.deepEqual(geo.backdrops.map((p) => p.data), [1]);
    assert.deepEqual(geo.overlays.map((p) => p.data), [17, 18, 0]);
  });

  it('entrance clips auto-open testimony at tick 10; Check lands at 30 and closes in 10', async () => {
    const geo = await geoOf();
    let v = createRoP5Montage({ match: 1, mismatch: 11, cancel: 12, geometry: geo });
    v = ticks(v, 9); // arrow/Cancel/Testimony clips: 10 cuts, durations 0
    assert.equal(v.state, ROP5_MONTAGE_STATE.INTRO);
    assert.deepEqual(ctlIds(v), [], 'no touch panel is shown before its clip ends');
    v = ticks(v, 1); // Testimony end @0x16656a -> ChangeState(4)
    assert.equal(v.state, ROP5_MONTAGE_STATE.TESTIMONY);
    v = ticks(v, 19); // open (12) ends at 21 counting the same-pass tick
    assert.ok(!ctlIds(v).includes('testimony-check'));
    v = ticks(v, 1); // Check clip (10) ends at tick 30
    assert.deepEqual(ctlIds(v), ['testimony-check']);
    const r = roP5MontageAction(v, { type: 'testimony-check' });
    assert.deepEqual(r.sounds, [50]);
    v = ticks(r.state, 9); // close clip: 10 cuts (data22)
    assert.equal(v.state, ROP5_MONTAGE_STATE.TESTIMONY);
    v = ticks(v, 1);
    assert.equal(v.state, ROP5_MONTAGE_STATE.INTRO, 'close end returns to prev [0x266]');
    assert.ok(ctlIds(v).includes('face-right') && ctlIds(v).includes('cancel'));
    assert.ok(!ctlIds(v).includes('ok'), 'OK waits for the first part change (@0x1661aa)');
  });

  it('dialog clips gate Yes/No and the close fade keeps native counts', async () => {
    const geo = await geoOf();
    let v = createRoP5Montage({ match: 21, mismatch: 22, cancel: 23, geometry: geo });
    v = ticks(v, 30);
    v = roP5MontageAction(v, { type: 'testimony-check' }).state;
    v = ticks(v, 10);
    v = act(v, { type: 'part', part: 0, dir: 1 });
    assert.equal(v.state, ROP5_MONTAGE_STATE.EDIT);
    v = ticks(v, 9);
    assert.ok(!ctlIds(v).includes('ok'), 'OK entrance (10 cuts) still running');
    v = ticks(v, 1);
    assert.ok(ctlIds(v).includes('ok'));
    assert.deepEqual(sounds(v, { type: 'ok' }), [48, 53]);
    v = act(v, { type: 'ok' });
    v = ticks(v, 24); // open 16 (data15) + Yes/No 10 same-pass = 25 total
    assert.deepEqual(ctlIds(v), []);
    v = ticks(v, 1);
    assert.deepEqual(ctlIds(v), ['yes', 'no']);
    v = act(v, { type: 'yes' }); // untouched board -> mismatch
    assert.equal(v.result, 22);
    v = ticks(v, 9); // close clip (data16, 10 cuts)
    assert.equal(v.state, ROP5_MONTAGE_STATE.ACCEPT_OK);
    v = ticks(v, 1);
    assert.equal(v.state, ROP5_MONTAGE_STATE.CLOSE_FADE);
    assert.equal(v.alpha, 10, 'the transition draw already steps the fade');
    v = ticks(v, 9);
    assert.equal(v.alpha, 100);
    assert.equal(v.finished, false);
    v = ticks(v, 1);
    assert.equal(v.finished, true);
    assert.equal(v.fired, 22);
  });

  it('paint emits native portrait layers, labels and pressed/idle arrows', async () => {
    const geo = await geoOf();
    let v = createRoP5Montage({ match: 1, mismatch: 11, cancel: 12, geometry: geo });
    v = ticks(v, 40); // through the auto-testimony (no Check yet: state 4)
    assert.equal(v.state, ROP5_MONTAGE_STATE.TESTIMONY);
    v = roP5MontageAction(v, { type: 'testimony-check' }).state;
    v = ticks(v, 10);
    v = act(v, { type: 'part', part: 0, dir: 1 }); // picks clamp to zeros
    const ops = roP5MontagePaintOps(v, 960, 640);
    const spr = ops.filter((o) => o.kind === 'sprite');
    assert.deepEqual(
      spr.filter((o) => o.role === 'montage-portrait')
        .map((o) => [o.sprite.setNo, o.sprite.dataIdx]),
      [[456, 0], [456, 6], [456, 13], [456, 18], [456, 9], [456, 22]],
      'hair-back, face, eye, nose, mouth, hair-front @0x1659d4',
    );
    const change = spr.find((o) => o.role === 'montage-part-change');
    assert.deepEqual([change.sprite.setNo, change.sprite.dataIdx, change.sprite.cutIdx], [455, 19, 0]);
    assert.ok(spr.some((o) => o.sprite.dataIdx === 1), 'backdrop frame data1');
    assert.ok(spr.some((o) => o.sprite.dataIdx === 18), 'looping overlay data18');
    const dec = new TextDecoder();
    const labels = ops.filter((o) => o.kind === 'minigame-label');
    assert.ok(labels.some((o) => dec.decode(o.bytes) === '얼굴형 (1/3)'),
      'part label keeps the native " (%d/%d)" format @0x279686');
    // Pressed element (type1) vs idle (type2/4) for the face-right arrow.
    const arrowAt = (st) => roP5MontagePaintOps(st, 960, 640)
      .find((o) => o.role === 'montage-arrow' && o.x === 758 && o.y === 158);
    assert.equal(arrowAt(v).sprite.dataIdx, 5, 'idle right arrow');
    assert.equal(arrowAt(roP5MontagePress(v, 'face-right')).sprite.dataIdx, 7, 'pressed right arrow');
    assert.equal(arrowAt(roP5MontagePress(roP5MontagePress(v, 'face-right'), null)).sprite.dataIdx, 5);
  });

  it('the u32 match word is signed: 0xffffffff fires nothing (A-MON-1)', () => {
    let v = createRoP5Montage({ match: 0xffffffff, mismatch: 11, cancel: 12 });
    assert.equal(v.match, -1, 'word stored as i32 [0x274], fire skips <0 @0x1662b2');
    v = act(v, { type: 'part', part: 0, dir: 1 });
    for (let i = 0; i < 4; i += 1) v = act(v, { type: 'part', part: 1, dir: 1 });
    for (let i = 0; i < 3; i += 1) v = act(v, { type: 'part', part: 2, dir: 1 });
    v = act(v, { type: 'part', part: 4, dir: 1 });
    assert.deepEqual(v.picks, [...ROP5_MONTAGE_CORRECT]);
    v = closed(act(act(v, { type: 'ok' }), { type: 'yes' }));
    assert.equal(v.finished, true);
    assert.equal(v.result, -1);
    assert.equal(v.fired, null, 'correct board with the sentinel releases bare');
  });

  it('shipped host path plays op241 end to end with native timing and sounds', async () => {
    const { play, sounds } = await minigameHost(
      241, [...mgU32(1506), ...mgU16(1507), ...mgU16(1507)],
      async (boot) => ({
        montageGeometry: await rop5MontageFormGeometry(readMinigameBytes, boot.tables, boot.surface),
      }),
    );
    let seq = 0;
    const tap = (f, id) => {
      const ctl = f.montage?.controls.find((c) => c.id === id);
      assert.ok(ctl, `control ${id} live (state ${f.montage?.state})`);
      const x = ctl.rect.x + (ctl.rect.w >> 1);
      const y = ctl.rect.y + (ctl.rect.h >> 1);
      play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'press', x, y });
      return play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'release', x, y });
    };
    const until = (pred, cap = 200) => {
      let f = play.frame();
      for (let i = 0; i < cap && !pred(f); i += 1) f = play.frame();
      assert.ok(pred(f), 'drive reaches the wanted frame');
      return f;
    };
    let f = until((x) => x.montage?.controls.some((c) => c.id === 'testimony-check'));
    tap(f, 'testimony-check');
    f = until((x) => x.montage?.state === ROP5_MONTAGE_STATE.INTRO
      && x.montage.controls.some((c) => c.id === 'face-right'));
    const steps = [['face', 1], ['hair', 4], ['eye', 3], ['mouth', 1]];
    for (const [part, n] of steps) {
      for (let i = 0; i < n; i += 1) { tap(f, `${part}-right`); f = play.frame(); }
    }
    assert.deepEqual([...f.montage.picks], [...ROP5_MONTAGE_CORRECT]);
    f = until((x) => x.montage?.controls.some((c) => c.id === 'ok'));
    // Touch glue (A-MON-2): press on OK + release elsewhere is
    // swallowed; press elsewhere + release on OK is swallowed.
    const ok = f.montage.controls.find((c) => c.id === 'ok');
    const cx = ok.rect.x + (ok.rect.w >> 1);
    const cy = ok.rect.y + (ok.rect.h >> 1);
    play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'press', x: cx, y: cy });
    const off = play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'release', x: 10, y: 10 });
    assert.equal(off.where, 'montage');
    play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'press', x: 10, y: 10 });
    play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'release', x: cx, y: cy });
    f = play.frame();
    assert.equal(f.montage.state, ROP5_MONTAGE_STATE.EDIT, 'neither broken tap opened the dialog');
    tap(f, 'ok');
    f = until((x) => x.montage?.controls.some((c) => c.id === 'yes'));
    assert.ok(f.ops.includes('sprite'), 'original set455 art reaches the scene plan');
    tap(f, 'yes');
    until((x) => play.status().events.includes('montage:1506'), 60);
    assert.deepEqual(sounds, [50, 51, 51, 51, 51, 51, 51, 51, 51, 51, 48, 53, 54]);
    until((x) => !play.status().waits.includes('minigame-montage'), 60);
  }, 120_000);
});

describe('rop5 visual contracts (P5-1..P5-5)', () => {
  const assetsRoot = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..', 'public', 'assets5');
  const readAsset = async (rel) => new Uint8Array(fs.readFileSync(path.join(assetsRoot, rel)));
  const readAssetJson = async (rel) => JSON.parse(fs.readFileSync(path.join(assetsRoot, rel), 'utf8'));

  it('Form 44 single-state visibility activates at most one sprite per ROP5_INTRO_VIS_GROUPS group', async () => {
    const { ROP5_INTRO_VIS_GROUPS } = await import('../../../src/packs/rop5/host/boot.js');
    const { rop5IntroActiveRegs } = await import('../../../src/packs/rop5/ui/intro-meta.js');
    for (const b22c of [1, 2, 3]) {
      for (const b22d of [0, 1]) {
        const active = rop5IntroActiveRegs({ b22c, b22d }, { kind: b22c, voiceId: -1 });
        for (let g = 0; g < ROP5_INTRO_VIS_GROUPS.length; g += 1) {
          const numRegs = ROP5_INTRO_VIS_GROUPS[g].filter((r) => typeof r === 'number');
          const shownInGroup = numRegs.filter((r) => active.has(r));
          assert.ok(shownInGroup.length <= 1, `group ${g} (b22c=${b22c}, b22d=${b22d}) has <=1 active reg (got ${shownInGroup.join(',')})`);
        }
        assert.equal(active.has(98), true, 'RBB1 touch panel always active');
        assert.equal(active.has(99), b22d === 1, 'RBB2 touch panel active iff b22d===1');
        assert.equal(active.has(102), false, 'VoiceBuyBtn stays hidden');
        assert.equal(active.has(103), false, 'VoiceDownloadBtn stays hidden');
      }
    }
  });

  it('Form 44 visible anchored controls fit inside [0..960, 0..640] with non-zero OnDraw panel paints & uniform scaling', async () => {
    const { createRoP5Boot, createRoP5TitleHosts } = await import('../../../src/packs/rop5/host/boot.js');
    const { parseRoP5Form } = await import('../../../src/packs/rop5/ui/forms.js');
    const { roP5AnchoredLayout } = await import('../../../src/packs/rop5/core/coords.js');
    const boot = await createRoP5Boot({
      fetchJson: readAssetJson, fetchBytes: readAsset, surface: { width: 960, height: 640 },
    });
    const hosts = await createRoP5TitleHosts({
      fetchJson: readAssetJson, fetchBytes: readAsset, manifest: boot.manifest,
      tables: boot.tables, surface: { width: 960, height: 640 },
      menuState: { b22d: 1, b234: 1 },
      createDrawable: async ({ w, h }) => ({ w, h }),
      createAudioElement: () => ({ play() {}, pause() {}, load() {}, remove() {}, removeAttribute() {} }),
    });
    const entered = hosts.formHost.enterForm(44);
    const list = hosts.formHost.drawList();
    const form44 = parseRoP5Form(await readAsset('blobs/gameui.png/1_43.bin'), { formIndex: 43 });
    const layout = roP5AnchoredLayout(form44, 960, 640);
    const hiddenSet = new Set(entered.hidden);
    for (let reg = 0; reg < form44.regOrder.length; reg += 1) {
      if (hiddenSet.has(reg)) continue;
      const r = layout.get(form44.regOrder[reg]);
      assert.ok(r && r.w > 0 && r.h > 0, `visible reg ${reg} is non-collapsed`);
      if (reg === 1) continue; // reg=1 sits under 1280-centered parent; its sprite part lands at x=417..545
      assert.ok(
        r.x >= 0 && r.y >= 0 && r.x + r.w <= 960 && r.y + r.h <= 640,
        `visible reg ${reg} fits strictly inside [0..960, 0..640] (got ${r.x},${r.y},${r.w},${r.h})`,
      );
    }
    const { drawCflUiForm } = await import('../../../src/packs/rop5/ui/cfl-ui/index.js');
    const { createCflUiIntroForm } = await import('../../../src/packs/rop5/ui/cfl-ui/forms/index.js');
    const { rop5IntroRowMeta } = await import('../../../src/packs/rop5/ui/intro-meta.js');
    const introAdapter = createCflUiIntroForm(form44, {
      surface: { width: 960, height: 640 },
      introMeta: rop5IntroRowMeta(boot.tables, 0),
      menu: { b22c: 1, b22d: 1, b22e: 0 },
      animatePanels: false,
    });
    const traceOps = [];
    const stubAssets = {
      spriteSet: () => ({
        header: { imageSetNo: 0 },
        links: [{ index: 0, flags: 0, amount: 100, scaleX: 100, scaleY: 100, rot: 0, selector: 0, rgb: [0, 0, 0] }],
        frames: [{ index: 0, linkIdx: 0, parts: [{ image: 0, dx: 0, dy: 0, flip: 0, link: 0 }] }],
        spriteDatas: Array.from({ length: 64 }, (_, i) => ({ index: i, cuts: [{ frame: 0, dx: 0, dy: 0, duration: 1, link: 0 }] })),
      }),
      spriteImage: () => ({ width: 20, height: 20 }),
      imageAt: () => ({ drawable: { width: 20, height: 20 }, w: 20, h: 20 }),
    };
    drawCflUiForm(null, introAdapter.form, stubAssets, { traceSink: (op) => traceOps.push(op) });
    const panelNames = new Set(traceOps.map((op) => op.panel));
    for (const panel of ['pnlBGLayer', 'pnlCharcterFace', 'pnlChapterTitle', 'pnlPartNumber', 'pnlChapterNumber', 'pnlSummaryText_MainEP', 'pnlComlateRateText', 'RightBottomBtn1', 'RightBottomBtn2']) {
      assert.ok(panelNames.has(panel), `Form 44 cfl-ui adapter emits real panel '${panel}'`);
    }
    assert.equal(list.stats.missingImages, 0);

    for (const [cw, ch] of [[358, 239], [1200, 800], [1620, 1080]]) {
      const transforms = [];
      let images = 0;
      let texts = 0;
      let rects = 0;
      const ctx = {
        canvas: { width: cw, height: ch },
        save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
        setTransform: (...a) => transforms.push(a),
        fillRect: () => { rects += 1; },
        drawImage: () => { images += 1; },
        fillText: () => { texts += 1; },
        strokeText() {},
        measureText: (s) => ({ width: String(s).length * 10 }),
      };
      const res = hosts.painters.paint(ctx, list, { width: 960, height: 640 });
      assert.equal(res.closed, false);
      assert.ok(res.painted >= 30, `${cw}x${ch} painted canonical cfl-ui ops (${res.painted})`);
      assert.ok(images > 20 && texts >= 2 && rects >= 1, `${cw}x${ch} painted images=${images} texts=${texts}`);
      assert.ok(
        transforms.some(([sx, b, c, sy]) => Math.abs(sx - cw / 960) < 1e-6 && b === 0 && c === 0 && Math.abs(sy - ch / 640) < 1e-6),
        `${cw}x${ch} applies uniform 960x640 transform`,
      );
    }
  });

  it('TalkBox/NamePlate/HUD/Router painters emit non-zero real paint ops', async () => {
    const {
      anchoredRoP5NamePlate,
      anchoredRoP5TalkBox,
      paintRoP5RouterStack,
      buildRop5FormPaintPlan,
      planRoP5TalkChrome,
    } = await import('../../../src/packs/rop5/render/form-paint.js');
    const { planRoP5Scene } = await import('../../../src/packs/rop5/render/scene.js');
    const { roP5HudFormOps } = await import('../../../src/packs/rop5/ui/hud.js');
    const { createRoP5FormRouter } = await import('../../../src/packs/rop5/ui/router.js');
    const { rop5RouterForms } = await import('../../../src/packs/rop5/host/boot.js');
    const talkBox = anchoredRoP5TalkBox('S', 'big', 960, 640);
    assert.deepEqual(talkBox.origin, { x: 78, y: 473 }, 'TalkS big text origin anchors inside bottom TalkBox (y=395..640)');
    const namePlate = anchoredRoP5NamePlate('L', 'big', 960, 640);
    assert.deepEqual({ x: namePlate.absX, y: namePlate.absY }, { x: 19, y: 411 }, 'TalkS big NamePlate anchors above TalkBox');
    const talkOps = planRoP5TalkChrome({
      printForm: 'S',
      smallUi: false,
      names: [{ side: 'L' }],
      choiceRows: [{ touch: { x: 0, y: 200, w: 960, h: 65 } }],
      surface: { width: 960, height: 640 },
    });
    const roles = talkOps.map((o) => o.role);
    for (const want of ['talk-box', 'talk-nameplate', 'talk-skip', 'talk-auto', 'talk-backlog']) {
      assert.ok(roles.includes(want), `TalkChrome emits '${want}'`);
    }
    // Wave 2: choices paint through the native SET_32 chrome, not a band rect.
    assert.ok(talkOps.some((o) => o.sprite?.setNo === 32), "TalkChrome emits native SET_32 choice chrome");
    assert.ok(!roles.includes('choice-band'), 'no wireframe choice band');
    const plan = planRoP5Scene({
      viewW: 960,
      viewH: 640,
      talkChrome: talkOps,
      fx: roP5HudFormOps({ surface: { width: 960, height: 640 }, observeVisible: true }),
    });
    assert.ok(plan.ops.some((o) => o.role === 'talk-box'), 'scene plan includes TalkBox');
    assert.ok(plan.ops.some((o) => o.role === 'hud-menubut'), 'scene plan includes Form-1 HUD');

    const forms = await rop5RouterForms(readAsset);
    const router = createRoP5FormRouter({ forms, surface: { width: 960, height: 640 } });
    for (const screen of ['route', 'gameMenu', 'options', 'popup']) {
      router.open(screen);
      let fills = 0;
      let texts = 0;
      const ctx = {
        save() {}, restore() {},
        fillRect: () => { fills += 1; },
        strokeRect() {},
        fillText: () => { texts += 1; },
        strokeText() {},
      };
      const count = paintRoP5RouterStack(ctx, router, null, { surface: { width: 960, height: 640 } });
      // Wave 1b/2: cfl-ui GameMenu and RouteMap are text-only headless (no synthetic plates).
      const fillsOk = screen === 'gameMenu' || screen === 'route' ? true : fills > 0;
      assert.ok(count > 0 && fillsOk && texts > 0, `router screen '${screen}' paints non-zero ops (${count})`);
      router.close();
    }

    // PG-20: Form 59 renders pnlTouch_LeftBtn / pnlTouch_RightBtn / pnlTouch_CloseBtn + view.text body
    router.open('confirm', {
      model: { callback: 'BackToMainMenu', text: 'PG20 테스트 본문', labels: { yes: '예', no: '아니오' } },
    });
    const plan59 = buildRop5FormPaintPlan(router, { surface: { width: 960, height: 640 } });
    assert.equal(plan59.frames[0].formId, 59);
    assert.equal(plan59.frames[0].body, 'PG20 테스트 본문');
    assert.deepEqual(
      plan59.frames[0].buttons.map((b) => [b.panel, b.label]),
      [['pnlTouch_CloseBtn', '닫기'], ['pnlTouch_LeftBtn', '예'], ['pnlTouch_RightBtn', '아니오']],
    );
    const drawnText = [];
    const ctx59 = {
      save() {}, restore() {},
      fillRect() {}, strokeRect() {},
      fillText: (t) => drawnText.push(t),
      strokeText() {},
    };
    paintRoP5RouterStack(ctx59, router, null, { surface: { width: 960, height: 640 } });
    for (const s of ['PG20 테스트 본문', '예', '아니오', '닫기']) {
      assert.ok(drawnText.includes(s), `Form 59 rendered '${s}'`);
    }
    router.close();
  });
});
});
