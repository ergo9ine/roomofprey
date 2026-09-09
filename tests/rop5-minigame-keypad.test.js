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
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rop5MinigameFormGeometry } from '../src/game/rop5/boot.js';
import { minigameHost, readMinigameBytes, mgU16, mgU32 } from './helpers/rop5-minigame-host.js';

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

import {
  createRoP5Keypad, pressRoP5Keypad, tickRoP5Keypad, takeRoP5KeypadSounds,
  roP5KeypadSurface, roP5KeypadFx, roP5KeypadDigitArt, hitTestRoP5Keypad, roP5KeypadDone,
  ROP5_KEYPAD_CHARS, ROP5_KEYPAD_KEYS, ROP5_KEYPAD_DISPLAY,
  ROP5_KEYPAD_STATE, ROP5_KEYPAD_SOUNDS, ROP5_KEYPAD_VERDICT_ANIM_TICKS,
  ROP5_KEYPAD_CANCEL_INTRO_TICKS,
} from '../src/ui/rop5/mg-keypad.js';
import { parseRoP5Tables } from '../src/game/rop5/tables.js';
import { parseRoP5SpriteSet, freshRoP5Anim, describeRoP5NextCut } from '../src/render/rop5/sprite.js';
import { planRoP5Scene, paintRoP5Scene } from '../src/render/rop5/scene.js';
import { createRoP5Minigame, handleRoP5MinigameInput } from '../src/render/rop5/minigame.js';
import { DEFAULT_PACK, extractEntry } from '../scripts/rop5-pack.mjs';
import {
  createRoP5Session, ROP5_VM_UNIMPLEMENTED, ROP5_VM_WAITS,
} from '../src/game/rop5/vm.js';
import { ROP5_OPCODES } from '../src/game/rop5/opcodes.js';
import { parseRoP5Script } from '../src/game/rop5/script.js';
import { parseRoP5Forms } from '../src/ui/rop5/forms.js';
import { roP5FormBlobIndex } from '../src/ui/rop5/router.js';
import { loadGameui } from './fixtures/rop5-ui/regen.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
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
    // Cancel is corner-anchored (S8=-128)
    const cancel = surf.keys.find((k) => k.key === 'cancel');
    assert.deepEqual(cancel.rect, { x: 0, y: 0, w: 130, h: 130 });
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
      assert.equal(node.tail.UNKNOWN_HEAD_S8, k.anchor === 'center' ? 68 : -128, `${k.key} anchor`);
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
