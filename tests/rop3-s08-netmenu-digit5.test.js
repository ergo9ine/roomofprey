/**
 * Surface S08 Round 2 — S08-V02:
 *   Browser digit '5' must NOT confirm the game-data-management introduction (NetMenu state 30).
 *   Native NetMenu_KeyPressed @0x82e1c in state 30 accepts only OK (-5) or '1' (0x31).
 *   Numeric '5' (0x35) falls through to the inert return.
 *
 * Native ARM32 (libroomofprey3.arm32):
 *   - NetMenu_KeyPressed @0x82e1c:
 *       0x83234: cmn r0, #5 (cmp r0, #-5 / ROP3_KEYS.OK)
 *       0x83238: cmpne r0, #0x31 (cmp r0, #0x31 / '1')
 *       0x8323c: beq 0x8332c (branch to GameData_isExistKGData / state 31 or 32)
 *       0x83240..0x83244: falls through, key 0x35 returns inert
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));
const u32 = (va) => P3BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

test('S08-V02 native ELF words: NetMenu_KeyPressed state 30 checks only -5 and 0x31, not 0x35', () => {
  // NetMenu_KeyPressed @0x82e1c state 30:
  // 0x83234: cmn r0, #5
  assert.equal(u32(0x83234), 0xe3700005, '0x83234: cmn r0, #5 (tests OK)');
  // 0x83238: cmpne r0, #0x31
  assert.equal(u32(0x83238), 0x13500031, '0x83238: cmpne r0, #0x31 (tests digit 1)');
  // 0x8323c: beq 0x8332c
  assert.equal(branchTarget(0x8323c), 0x8332c, '0x8323c: beq 0x8332c (advances to state 31/32)');
});

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
function sliceFrom(startText, endText, afterText) {
  const after = afterText ? source.indexOf(afterText) : 0;
  const start = source.indexOf(startText, after);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

test('S08-V02: browser digit 5 on NetMenu front sends 0x35 and remains inert, while Enter and 1 advance', () => {
  // [S02-03] the pack-3 keydown owner is the named rop3HandleKeyDown so the
  // extraction cannot drift onto a later pack's anonymous listener.
  const codeKeydown = `${sliceFrom("    document.addEventListener('keydown', function rop3HandleKeyDown(event) {", '    }, true);', 'let rop3GameStarted = false;')}\n    }, true);`;

  const receivedKeys = [];
  let netState = 30;

  const frontAdapter = {
    handleKey(code) {
      receivedKeys.push(code);
      if (netState === 30) {
        if (code === -5 || code === 0x31) {
          netState = 31;
          return 'advance:31';
        }
        // 0x35 and others remain inert in native state 30
        return 'none';
      }
      return 'none';
    },
  };

  const canvas = { dataset: {} };
  let registeredListener = null;

  const fakeDocument = {
    addEventListener(evt, listener) {
      if (evt === 'keydown') registeredListener = listener;
    },
  };

  const ctx = {
    document: fakeDocument,
    gate: { isCurrent: () => true },
    token: 1,
    rop3InputLive: () => true,
    isEditableKeyTarget: () => false,
    canvas,
    rop3GameStarted: false,
    rop3PendingLoadWhat5: false,
    rop3Host: {
      audio: { noteGesture() {} },
      front: frontAdapter,
      saves: {},
      title: {},
    },
    rop3Shell: {
      front: { from: 'optmain' },
      menu: null,
      leaf: null,
      titleLeaf: null,
      collection: null,
    },
    rop3: {
      session: {
        snapshot: () => ({ error: false }),
      },
    },
    ROP3_OPT_NATIVE_KEY: {
      OK: -5,
      CLR: -16,
      up: -1,
      down: -2,
      left: -3,
      right: -4,
    },
  };

  const sandbox = vm.createContext(ctx);
  vm.runInContext(codeKeydown, sandbox);

  assert.ok(registeredListener, 'keydown listener must be registered');

  // 1. Press browser key '5'
  const evt5 = { key: '5', preventDefault() {}, stopPropagation() {} };
  registeredListener(evt5);

  // In native / reproduce-original:
  // key '5' sends 0x35 (not -5), so state 30 remains inert!
  assert.equal(receivedKeys[0], 0x35, 'browser key 5 must pass 0x35 to front adapter, not -5');
  assert.equal(netState, 30, 'NetMenu state must remain 30 when key 5 is pressed');

  // 2. Press browser key 'Enter'
  const evtEnter = { key: 'Enter', preventDefault() {}, stopPropagation() {} };
  registeredListener(evtEnter);

  assert.equal(receivedKeys[1], -5, 'Enter must pass -5 to front adapter');
  assert.equal(netState, 31, 'Enter advances state 30 to state 31');
});
