/** S05-01: Unmapped keyboard keys dismiss quick-save and collection-save notices.
 *
 *  Native reference:
 *  - classes.dex MainActivity.toWipiKey (code_off 0x3d634) / dispatchKeyEvent (0x3d574):
 *    toWipiKey maps only Android keycodes 7..23, Back=4, and Enter=66; default returns 0.
 *    dispatchKeyEvent tests that result at 0x3d5b6 and goes to Activity.dispatchKeyEvent
 *    at 0x3d5ec without queueKey when 0. Shift=59, A=29 and Tab=61 never call the guest.
 *  - libroomofprey2.arm32 QuikSave_KeyPressed @0x45a8c:
 *    0x45aa4 checks _saveStep == 1 (cmp r2, #1; beq 0x45ab0; pop {r4, pc}).
 *    0x45ad8 calls GameFrame_SetElementFunc, then 0x45ad4 closes the popup via
 *    MenuFrame_keyPressPopupMsg(-5). An unmapped Android key never reaches this function.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { rop2NativeKeyForBrowserKey, rop2KeyIntent } from '../src/ui/rop2/keys.js';
import { saveFlowSelect, saveFlowGate } from '../src/ui/rop2/secondary.js';
import { extractRoP2KeydownListener, extractFunction, APP_SRC } from './helpers/rop2-host-test-harness.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    if (buf.readUInt32LE(off) !== 1) continue;
    const pOffset = buf.readUInt32LE(off + 4);
    const pVaddr = buf.readUInt32LE(off + 8);
    const pFilesz = buf.readUInt32LE(off + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) return pOffset + (va - pVaddr);
  }
  throw new Error(`VA 0x${va.toString(16)} not in PT_LOAD`);
}

function branchTarget(buf, va) {
  const instr = buf.readUInt32LE(vaOff(buf, va));
  const op = instr & 0x0f000000;
  if (op === 0x0b000000 || op === 0x0a000000) {
    let imm = instr & 0x00ffffff;
    if (imm & 0x00800000) imm |= 0xff000000;
    return (va + 8 + (imm << 2)) >>> 0;
  }
  return null;
}

const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.readFileSync(BIN_PATH);

test('S05-01 native words: QuikSave_KeyPressed @0x45a8c accepts callbacks only when _saveStep == 1', () => {
  // QuikSave_KeyPressed @0x45a8c
  // 0x45aa4: cmp r2, #1
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x45aa4)), 0xe3520001, 'cmp r2, #1 @0x45aa4');
  // 0x45aa8: beq #0x45ab0
  assert.equal(branchTarget(BIN, 0x45aa8), 0x45ab0, 'beq #0x45ab0 @0x45aa8');
  // 0x45aac: pop {r4, pc} (early return when step != 1)
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x45aac)), 0xe8bd8010, 'pop {r4, pc} @0x45aac');

  // ordinary save branch: 0x45ad8 calls GameFrame_SetElementFunc @0x432f4
  assert.equal(branchTarget(BIN, 0x45ad8), 0x432f4, 'bl GameFrame_SetElementFunc @0x45ad8');
  // 0x45ad4: b MenuFrame_keyPressPopupMsg @0x614b4 with r0 = -5 (mvn r0, #4 @0x45acc)
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x45acc)), 0xe3e00004, 'mvn r0, #4 @0x45acc');
  assert.equal(branchTarget(BIN, 0x45ad4), 0x614b4, 'b MenuFrame_keyPressPopupMsg @0x45ad4');
});

test('S05-01 host production route: unmapped keyboard keys do not dismiss quick-save completion notice', () => {
  let worldSaveStep = 1; // save completed notice (_saveStep == 1)
  let collSaveStep = 0;
  let popupsPublished = [];

  const scope = {
    rop2InputLive: () => true,
    rop2Host: { audio: { noteGesture() {}, handle() {} } },
    rop2MenuKeyConsumed: false,
    gate: { isCurrent: () => true },
    token: 1,
    rop2Menu: { isOpen: () => false },
    isEditableKeyTarget: () => false,
    rop2GameStarted: true,
    rop2: { dialogueInputBlocked: () => false, isScenePaintPending: () => false, session: { wait: null } },
    rop2CollSaveStep: 0,
    rop2CollSaveJustSaved: false,
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2KeyLatch: { code: 0 },
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    canvas: { dataset: {} },
    saveFlowGate,
    saveFlowSelect,
    publishRoP2SavePopup: (p) => { popupsPublished.push(p); },
    installRoP2DefaultFrameRate: () => {},
    get rop2WorldSaveStep() { return worldSaveStep; },
    set rop2WorldSaveStep(v) { worldSaveStep = v; },
    get rop2CollSaveStep() { return collSaveStep; },
    set rop2CollSaveStep(v) { collSaveStep = v; },
  };

  const modalInputSrc = extractFunction(APP_SRC, 'rop2WorldSaveModalInput');
  const keydownSrc = extractRoP2KeydownListener(APP_SRC);

  const runner = new Function('scope', `with (scope) {
    ${modalInputSrc}
    const listener = ${keydownSrc};
    return {
      fire: (key) => {
        let prevented = false;
        let stopped = false;
        listener({
          key,
          target: null,
          preventDefault: () => { prevented = true; },
          stopPropagation: () => { stopped = true; },
        });
        return { prevented, stopped };
      },
      touchAck: () => rop2WorldSaveModalInput(),
      getStep: () => rop2WorldSaveStep,
      getCollStep: () => rop2CollSaveStep,
    };
  }`)(scope);

  // 1. Shift key is unmapped in toWipiKey (classes.dex returns 0).
  assert.equal(rop2NativeKeyForBrowserKey('Shift', { numpad: true }), null);
  const shiftRes = runner.fire('Shift');
  assert.equal(runner.getStep(), 1, 'Shift must not dismiss the quick-save completion notice');
  assert.equal(shiftRes.prevented, false, 'unmapped key is not swallowed/prevented');

  // 2. Letter 'a' is unmapped in toWipiKey.
  assert.equal(rop2NativeKeyForBrowserKey('a', { numpad: true }), null);
  runner.fire('a');
  assert.equal(runner.getStep(), 1, 'letter "a" must not dismiss the quick-save completion notice');

  // 3. Tab key is unmapped in toWipiKey.
  assert.equal(rop2NativeKeyForBrowserKey('Tab', { numpad: true }), null);
  runner.fire('Tab');
  assert.equal(runner.getStep(), 1, 'Tab must not dismiss the quick-save completion notice');

  // 4. Mapped phone key (Enter) acknowledges and closes the notice.
  assert.notEqual(rop2NativeKeyForBrowserKey('Enter', { numpad: true }), null);
  const enterRes = runner.fire('Enter');
  assert.equal(runner.getStep(), 0, 'Enter acknowledges and closes the quick-save completion notice');
  assert.equal(enterRes.prevented, true, 'mapped key acknowledges and is consumed');

  // 5. Touch acknowledgement path (rop2SaveTouchFrameHead @0x45a78 -> rop2WorldSaveModalInput):
  worldSaveStep = 1;
  const touchAcked = runner.touchAck();
  assert.equal(touchAcked, true, 'touch acknowledges quick-save completion notice');
  assert.equal(runner.getStep(), 0, 'notice dismissed after touch acknowledgement');

  // 6. Test collection save notice (_saveStep == 1)
  worldSaveStep = 0;
  collSaveStep = 1;
  popupsPublished = [];

  runner.fire('Shift');
  assert.equal(runner.getCollStep(), 1, 'Shift must not dismiss collection save notice');

  runner.fire('Tab');
  assert.equal(runner.getCollStep(), 1, 'Tab must not dismiss collection save notice');

  runner.fire('Enter');
  assert.equal(runner.getCollStep(), 0, 'Enter acknowledges and closes collection save notice');
});
