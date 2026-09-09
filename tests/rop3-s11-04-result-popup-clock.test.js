/** S11-04 — Item-result popup blinking uses MainFrame clock instead of popup clock.
 *
 *  Native re-derivation (guest3.arm32):
 *   - EventMgr_drawDnArrow @0x42204:
 *     0x42214: bl #0x84df8 (MainFrame_Get)
 *     0x4221c: ldr r2, [r0] (reads signed frame count of MainFrame)
 *     0x42220-0x42238: computes remainder modulo 10
 *     0x4223c: cmp r2, #4
 *     0x42244: bgt #0x42350 (skips drawing arrows when frame % 10 > 4)
 *   - Neither Item_processItemDisAsm @0x69dd4 nor notice popup opening
 *     resets MainFrame; arrow blinking follows the global MainFrame count.
 *
 *  Port defect:
 *   - rop3QuickMenuSlice passed `popupFrameNo: ntPopup ? (rop3SelectFrameNo = (rop3SelectFrameNo + 1) % 10) : null`
 *     using an independent rop3SelectFrameNo that was disconnected from q.frame / MainFrame.
 *   - Waiting in the inventory before disassembly shifted the blink phase because
 *     rop3SelectFrameNo stayed at 0 and advanced to 1 on first popup frame, while
 *     native global frame reached e.g. 5 (where arrows are hidden).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { fnSource } from './helpers/host-input-source.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

test('S11-04 native words: EventMgr_drawDnArrow calls MainFrame_Get and tests frame % 10 <= 4', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  // EventMgr_drawDnArrow @0x42204:
  // 0x42214: bl #0x84df8 (MainFrame_Get) -> 0xeb010af7
  assert.equal(BIN.readUInt32LE(0x42214), 0xeb010af7, 'bl MainFrame_Get @0x42214');
  // 0x4221c: ldr r2, [r0] -> 0xe5902000
  assert.equal(BIN.readUInt32LE(0x4221c), 0xe5902000, 'ldr r2, [r0] @0x4221c');
  // 0x4223c: cmp r2, #4 -> 0xe3520004
  assert.equal(BIN.readUInt32LE(0x4223c), 0xe3520004, 'cmp r2, #4 @0x4223c');
  // 0x42244: bgt #0x42350 -> 0xca000041
  assert.equal(BIN.readUInt32LE(0x42244), 0xca000041, 'bgt 0x42350 @0x42244');
});

test('S11-04: rop3QuickMenuSlice passes MainFrame q.frame as popupFrameNo, not a separate counter', async () => {
  let mainFrameCount = 0;
  const q = {
    bag: [1, 2, 3], sel: 0, cur0: 0, state: 1, anim: 0, frame: 0,
    roster: [],
  };
  const shell = { leaf: { kind: 'item', qm: q, qmSnapshot: { width: 240 }, cursor: 0 } };
  let capturedOptions = null;

  const session = {
    wait: 'popup',
    popup: { kind: 'item', id: 5 },
    mainFrameProcess: () => {
      mainFrameCount += 1;
      return mainFrameCount;
    },
    menuTap: () => {},
  };

  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3: {
      session,
      paintQuickMenu: async (opts) => {
        capturedOptions = opts;
        return { calls: [] };
      },
    },
    rop3TouchLayouts: { bagPages: { 1: {} } },
    rop3QmBusy: false,
    rop3SelectFrameNo: 0,
    rop3Content: { textBanks: { 't/T_GM': { entries: [] } } },
    rop3ShellText: () => '',
    rop3ShellCatalog: (fn, id) => fn(id),
    getRoP3ItemName: (id) => `Item ${id}`,
    getRoP3ItemDsc: () => '',
    getCharName: () => '',
    getCharJob: () => '',
    getKeywordSubect: () => '',
    getProfileSubect: () => '',
    rop3QmExec: () => {},
    rop3BankAct: () => null,
    rop3LeafTap: () => 'none',
  });

  vm.runInContext(fnSource('rop3QuickMenuSlice'), context);

  // Advance idle inventory frames: frame counter advances to 4
  for (let i = 0; i < 4; i += 1) {
    session.mainFrameProcess();
  }
  // mainFrameCount is now 4.
  // Next rop3QuickMenuSlice call advances mainFrameProcess to 5 and sets q.frame = 5.
  context.rop3QuickMenuSlice();
  await new Promise((done) => setTimeout(done, 50));

  assert.ok(capturedOptions, 'paintQuickMenu called');
  assert.equal(q.frame, 5, 'inventory frame is at MainFrame count 5');
  assert.equal(
    capturedOptions.popupFrameNo,
    5,
    `popupFrameNo must match global MainFrame count 5 (at base it was ${capturedOptions.popupFrameNo} from rop3SelectFrameNo)`,
  );
});

test('S11-04: room acquisition frames advance MainFrame once per frame (5,6,7 from counter 4, not 6,8,10)', async () => {
  // Native rule (MainFrame_Process @0x6e4d8, EventMgr_drawDnArrow @0x42204, EventMgr_drawEvtPopup @0x42368):
  // MainFrame_Process runs once per timer delivery (e.g. 4 -> 5 -> 6 -> 7).
  // Neither the acquisition popup nor EventMgr_drawEvtPopup steps the frame again.
  const recordedPopupFrames = [];
  let mainFrameCount = 4;
  const session = {
    _mainFrameCount: 4,
    wait: 'popup',
    popup: { kind: 'item', id: 5 },
    snapshot: () => ({ wait: 'popup', popup: session.popup }),
    mainFrameProcess: () => {
      mainFrameCount += 1;
      session._mainFrameCount = mainFrameCount;
      return mainFrameCount;
    },
    heldRenderFrame: () => {
      // vm-rop3.js:3947 heldRenderFrame calls mainFrameProcess
      return session.mainFrameProcess();
    },
  };
  const shell = { leaf: null, front: null, collection: null, menu: null };
  const context = vm.createContext({
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3PumpLastTs: 0,
    rop3Shell: shell,
    rop3Host: { saves: {}, audio: { poll() {} } },
    rop3Fx: {},
    rop3Content: { textBanks: { 't/T_GM': { entries: [] } } },
    canvas: { dataset: {} },
    rop3ShellCatalog: () => '',
    getRoP3ItemName: () => '',
    getCharName: () => '',
    getKeywordSubect: () => '',
    getProfileSubect: () => '',
    syncRoP3SelectMount: () => {},
    rop3PublishWorld3Dispatch: () => {},
    drainRoP3Audio: () => {},
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal: () => {},
    publishRoP3VmState: () => {},
    rop3PaintWaitOverlays: () => {},
    rop3RenderRoomWithBand: async () => {
      session.heldRenderFrame();
    },
    rop3: {
      session,
      paintAcquisition: (p, catalog, { frameNo }) => {
        recordedPopupFrames.push(frameNo);
      },
    },
  });

  vm.runInContext(fnSource('rop3GameSlice'), context);

  // Execute 3 room acquisition frames starting at mainFrameCount = 4
  for (let i = 0; i < 3; i += 1) {
    await context.rop3GameSlice();
  }

  // Native MainFrame_Process / EventMgr_drawDnArrow:
  // Each held frame steps MainFrame once: 4 -> 5, 5 -> 6, 6 -> 7.
  // Both room and acquisition popup read the same counter (5, 6, 7).
  // At base: line 34249 called mainFrameProcess a second time, giving 6, 8, 10.
  assert.deepEqual(
    recordedPopupFrames,
    [5, 6, 7],
    `popup frames must be [5, 6, 7], received ${JSON.stringify(recordedPopupFrames)}`,
  );
  assert.equal(session._mainFrameCount, 7, 'global MainFrame count advanced exactly 3 times across 3 frames');
});
