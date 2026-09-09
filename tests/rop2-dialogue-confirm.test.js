import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { loadRoP2Scenario, decodeRoP2FunctionBytes } from '../src/game/rop2/scenario.js';
import { createRoP2AcquisitionAdapter } from '../src/ui/rop2/host/acquisition.js';
import { createRoP2KeyLatch } from '../src/ui/rop2/keylatch.js';
import { rop2NativeKeyForBrowserKey, rop2KeyIntent } from '../src/ui/rop2/keys.js';
import { APP_SRC, buildHostHarness } from './helpers/rop2-host-test-harness.js';

// [S01-01] Native EventMgr_keyPressedInTextBox @0x3d1f8:
// Manual dialogue OK ends only in EventMgr_initTextBox @0x3a3b8 (0x3d28c); it clears
// the textbox (+0x7e := -1 @0x3a3ec) and returns without executing script actions.
// EventMgr_isNtPopup @0x397bc tests popup type <= 3 (types 0..3: item, char, keyword, profile).
// EventMgr_closeEvtPopup @0x39780 writes popup fields -1 and returns (0x39794-0x397a0).
// Following script actions execute on the next scheduled event frame tick (EventMgr_Render
// -> tickEvent -> doInterpreteScript @0x3f120).

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

test('S01-01: native EventMgr_keyPressedInTextBox and closeEvtPopup execute no actions; isNtPopup accepts 0..3', () => {
  const binPath = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  if (fs.existsSync(binPath)) {
    const buf = fs.readFileSync(binPath);
    // 0x3d28c: b EventMgr_initTextBox @0x3a3b8
    assert.equal(buf.readUInt32LE(0x3d28c) >>> 24, 0xea, 'b initTextBox');
    // 0x397a0: bx lr (EventMgr_closeEvtPopup return)
    assert.equal(buf.readUInt32LE(0x397a0), 0xe12fff1e, 'bx lr in closeEvtPopup');
    // 0x397c0: cmp r0, #3 in EventMgr_isNtPopup (accepts unsigned 0..3)
    assert.equal(buf.readUInt32LE(0x397c0), 0xe3500003, 'cmp r0, #3 in EventMgr_isNtPopup');
  }
});

function createSession(instructions) {
  const maps = [
    {
      id: 0,
      imageId: 0,
      functions: {
        count: 1,
        chunks: [{ id: 0, instructions }],
      },
      conditions: { count: 1, chunks: [{ id: 0, hex: '' }] },
      sprites: [],
    },
  ];
  const dims = new Map([[0, { w: 275, h: 206 }]]);
  return new RoP2GameSession({ maps, sprites: [], imageDimensions: dims, gamePack: ROP2_PACK, clearCount: 0 });
}

test('S01-01: manual dialogue advance clears presentation only; next opcode executes on scheduled tick', () => {
  // Opening f25-like sequence: op45 text137, op73 keyword, op73 keyword
  const instructions = [
    { opcode: 45, operands: Uint8Array.from([137]), offset: 0 },
    { opcode: 73, operands: Uint8Array.from([0, 1]), offset: 10 },
    { opcode: 73, operands: Uint8Array.from([1, 1]), offset: 20 },
  ];
  const session = createSession(instructions);
  session.loadMap(0);
  session.funcQueue = [{ id: 0, pc: 0, instructions }];
  session.pump();

  assert.equal(session.wait, 'dialogue');
  assert.notEqual(session.dialogue, null);
  assert.equal(session.funcQueue[0].pc, 1);

  // Manual acknowledgment via requestDialogueAdvance
  const requested = session.requestDialogueAdvance(() => true);
  assert.equal(requested, true);

  // Presentation is cleared immediately (dialogue is null)
  assert.equal(session.dialogue, null, 'dialogue presentation is cleared immediately');
  assert.equal(session.hasPendingNativeWaitAck(), true, 'native wait ack is pending');

  // Script has NOT advanced to op73 yet during the input callback
  assert.equal(session.funcQueue[0].pc, 1, 'opcode 73 has not executed during input');

  // Scheduled frame tick consumes the ack and executes op73 (which yields)
  session.tick(50);
  assert.equal(session.funcQueue[0].pc, 2, 'opcode 73 executed on the scheduled frame tick');
  assert.equal(session.wait, 'yield', 'op73 yielded on the scheduled frame tick');

  // Next frame tick services yield and reaches the second op73
  session.tick(50);
  assert.equal(session.funcQueue[0].pc, 3, 'second opcode 73 executed on next frame tick');
});

test('S01-01: popup dismiss clears presentation only; next opcode executes on scheduled tick', () => {
  // op72 keyword popup (val 2), followed by op73 keyword set (val 1)
  const instructions = [
    { opcode: 72, operands: Uint8Array.from([5, 2]), offset: 0 },
    { opcode: 73, operands: Uint8Array.from([6, 1]), offset: 10 },
  ];
  const session = createSession(instructions);
  session.loadMap(0);
  session.funcQueue = [{ id: 0, pc: 0, instructions }];
  session.pump();

  assert.equal(session.wait, 'popup');
  assert.notEqual(session.popup, null);
  assert.equal(session.funcQueue[0].pc, 1);

  // Dismiss popup via requestPopupDismiss
  const requested = session.requestPopupDismiss(() => true);
  assert.equal(requested, true);

  // Presentation is cleared immediately (popup is null)
  assert.equal(session.popup, null, 'popup presentation cleared immediately');
  assert.equal(session.hasPendingNativeWaitAck(), true, 'native wait ack pending');

  // Following op73 has NOT executed yet
  assert.equal(session.funcQueue[0].pc, 1, 'following op73 has not executed during input');

  // Scheduled frame tick consumes ack and executes following op73
  session.tick(50);
  assert.equal(session.funcQueue[0].pc, 2, 'op73 executed on scheduled frame tick');
});

test('S01-01: profile popup type 3 (op74 shipped opening) dismisses via native ack without throwing', () => {
  // Shipped opening Scene 0 Function 25: op74 creates profile popup type 3, followed by op69 (fade)
  const instructions = [
    { opcode: 74, operands: Uint8Array.from([0]), offset: 71 },
    { opcode: 69, operands: Uint8Array.from([1, 1]), offset: 73 },
  ];
  const session = createSession(instructions);
  session.loadMap(0);
  session.funcQueue = [{ id: 0, pc: 0, instructions }];
  session.pump();

  assert.equal(session.wait, 'popup');
  assert.notEqual(session.popup, null);
  assert.equal(session.popup.type, 3, 'op74 creates profile popup type 3');
  assert.equal(session.funcQueue[0].pc, 1);

  // Manual acknowledgment via requestPopupDismiss (used by rop2Seams.popupDismiss / acquisition adapter)
  const requested = session.requestPopupDismiss(() => true);
  assert.equal(requested, true, 'requestPopupDismiss accepts profile popup type 3 in pack 2');

  // Presentation is cleared immediately (popup is null)
  assert.equal(session.popup, null, 'popup presentation cleared immediately');
  assert.equal(session.hasPendingNativeWaitAck(), true, 'native wait ack pending');

  // Following op69 has NOT executed yet during input
  assert.equal(session.funcQueue[0].pc, 1, 'following opcode has not executed during input');

  // Scheduled frame tick consumes ack and executes op69
  session.tick(50);
  assert.equal(session.funcQueue[0].pc, 2, 'op69 executed on scheduled frame tick');
});

test('S01-01: pack 2 accepts popup types 0..3 and rejects type 4+; pack 1 rejects type 3', () => {
  // Pack 2 supports types 0, 1, 2, 3
  for (const type of [0, 1, 2, 3]) {
    const session = createSession([{ opcode: 73, operands: Uint8Array.from([0, 1]), offset: 0 }]);
    session.loadMap(0);
    session.wait = 'popup';
    session.popup = { type, id: 1 };
    assert.equal(session.requestPopupDismiss(() => true), true, `pack 2 accepts popup type ${type}`);
  }

  // Pack 2 rejects type 4 (select popup)
  {
    const session = createSession([{ opcode: 73, operands: Uint8Array.from([0, 1]), offset: 0 }]);
    session.loadMap(0);
    session.wait = 'popup';
    session.popup = { type: 4, id: 1 };
    assert.throws(
      () => session.requestPopupDismiss(() => true),
      /unsupported popup type 4/,
      'pack 2 rejects popup type 4'
    );
  }

  // Pack 1 accepts 0..2 but rejects type 3
  {
    const session = createSession([{ opcode: 73, operands: Uint8Array.from([0, 1]), offset: 0 }]);
    session.gamePack = { id: 1 };
    session.loadMap(0);
    session.wait = 'popup';
    session.popup = { type: 3, id: 1 };
    assert.throws(
      () => session.requestPopupDismiss(() => true),
      /unsupported popup type 3/,
      'pack 1 rejects popup type 3'
    );
  }
});

function setupShippedOpeningOp74(customSrc = APP_SRC, latchOverrides = {}) {
  const mapsPath = fs.existsSync(path.join(ROOT, 'public', 'assets2', 'maps.json'))
    ? path.join(ROOT, 'public', 'assets2', 'maps.json')
    : path.join(ROOT, '.analysis', 'rop2', 'assets', 'maps.json');
  const mapsJson = JSON.parse(fs.readFileSync(mapsPath, 'utf8'));
  const scenario = loadRoP2Scenario(mapsJson);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.loadMap(0);
  const sc0 = scenario.byScene.get(0);
  const f25Chunk = sc0.functions.chunks.find((c) => c.id === 25);
  const f25Ins = decodeRoP2FunctionBytes(Uint8Array.from(Buffer.from(f25Chunk.hex, 'hex')));
  assert.equal(f25Ins[30].opcode, 74, 'op74 profile popup at index 30');
  assert.equal(f25Ins[30].offset, 71, 'op74 at offset 71');
  assert.equal(f25Ins[31].opcode, 69, 'op69 fade at offset 73');
  assert.equal(f25Ins[31].offset, 73, 'byte 73 is following opcode');
  assert.equal(f25Ins[32].opcode, 74, 'op74 profile popup at offset 76');
  assert.equal(f25Ins[32].offset, 76, 'byte 76 reached on continuation');

  session.wait = null;
  session.funcQueue = [{ id: 25, pc: 30, instructions: f25Ins }];
  session.pump();
  assert.equal(session.wait, 'popup');
  assert.notEqual(session.popup, null);
  assert.equal(session.popup.type, 3, 'scene0/f25 op74 creates profile popup type 3');
  assert.equal(session.funcQueue[0].pc, 31, 'PC is 31 (next opcode is at byte 73)');

  const canvas = { dataset: {} };
  const rop2KeyLatch = createRoP2KeyLatch();
  const rop2 = {
    session,
    advanceRoomTick: () => false,
  };
  const rop2Host = {
    title: { tick() {} },
    select: { tick() {} },
    gameover: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    credits: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    audio: { noteGesture() {}, handle() {} },
    acquisition: null,
  };
  const rop2Hud = {
    eventZones: {
      left: { x0: 0, x1: 40, y0: 383, y1: 398 },
      right: { x0: 198, x1: 238, y0: 383, y1: 398 },
    },
  };
  const factory = buildHostHarness(customSrc, latchOverrides);
  const host = factory(
    rop2, canvas, rop2KeyLatch, rop2Host, rop2Hud,
    { isOpen: () => false }, { open: false }, 0, () => false, { isCurrent: () => true }, 1,
    rop2NativeKeyForBrowserKey, rop2KeyIntent
  );
  rop2Host.acquisition = createRoP2AcquisitionAdapter({
    session: host.rop2Session,
    content: () => ({}),
  });
  rop2Host.acquisition.mount();

  return { session, host, rop2Host, rop2KeyLatch, f25Ins, canvas };
}

test('S01-01: shipped opening scene0/f25 op74 profile popup type 3: production keydown OK/#, queued touch, zero input-time ticks and next-frame continuation', async () => {
  // 1. Production keydown 'Enter' (OK) through actual onKeydown and rop2GameSlice
  {
    const { session, host, f25Ins } = setupShippedOpeningOp74();
    host.onKeydown({ key: 'Enter', target: null, preventDefault() {}, stopPropagation() {} });
    assert.equal(session.popup, null, 'popup type 3 cleared immediately');
    assert.equal(session.hasPendingNativeWaitAck(), true, 'native wait ack pending');
    assert.equal(session.funcQueue[0].pc, 31, 'zero input-time ticks: PC remains at byte 73');
    assert.equal(f25Ins[session.funcQueue[0].pc].offset, 73);

    // Scheduled tick consumes ack and executes opcode at byte 73
    host.rop2GameSlice();
    assert.equal(session.funcQueue[0].pc, 32, 'scheduled tick executed op69');
    assert.equal(f25Ins[session.funcQueue[0].pc].offset, 76, 'byte 76 reached on scheduled continuation');
  }

  // 2. Production keydown '#' through actual onKeydown and rop2GameSlice
  {
    const { session, host, f25Ins } = setupShippedOpeningOp74();
    host.onKeydown({ key: '#', target: null, preventDefault() {}, stopPropagation() {} });
    assert.equal(session.popup, null, 'popup type 3 cleared immediately');
    assert.equal(session.hasPendingNativeWaitAck(), true, 'native wait ack pending');
    assert.equal(session.funcQueue[0].pc, 31, 'zero input-time ticks: PC remains at byte 73');
    assert.equal(f25Ins[session.funcQueue[0].pc].offset, 73);

    host.rop2GameSlice();
    assert.equal(session.funcQueue[0].pc, 32);
    assert.equal(f25Ins[session.funcQueue[0].pc].offset, 76, 'byte 76 reached on scheduled continuation');
  }

  // 3. Queued touch through actual routeRoP2LogicalTap and rop2GameSlice
  {
    const { session, host, rop2KeyLatch, f25Ins } = setupShippedOpeningOp74();
    await host.routeRoP2LogicalTap(120, 200);
    assert.notEqual(session.popup, null, 'popup is RETAINED on touch press');
    assert.equal(session.wait, 'popup');
    assert.equal(session.funcQueue[0].pc, 31, 'zero input-time ticks: PC remains at byte 73');
    assert.deepEqual(rop2KeyLatch.touch, { x: 120, y: 200 }, 'touch point latched in production latch.touch');

    // Next frame: rop2GameSlice consumes touch at frame head, dismisses popup, and runs one tick
    host.rop2GameSlice();
    await Promise.resolve(); // flush async rop2EventTouchFrame
    assert.equal(rop2KeyLatch.touch, null, 'production latch.touch consumed at frame head');
    assert.equal(session.popup, null, 'popup dismissed at frame head');
    assert.equal(session.funcQueue[0].pc, 32, 'scheduled tick advanced PC');
    assert.equal(f25Ins[session.funcQueue[0].pc].offset, 76, 'reaches byte 76');
  }

  // 4. Killer check: Mutant with session.tick(50) in popupDismiss MUST be killed
  {
    const mutantSrc = APP_SRC.replace(
      /rop2\.session\.requestPopupDismiss\(\(\) => true\);/,
      'rop2.session.requestPopupDismiss(() => true); rop2.session.tick(50);'
    );
    assert.notEqual(mutantSrc, APP_SRC, 'mutant applied');

    // Mutant keydown tick test: ticks prematurely at input time
    const { session: mSession, host: mHost } = setupShippedOpeningOp74(mutantSrc);
    mHost.onKeydown({ key: 'Enter', target: null, preventDefault() {}, stopPropagation() {} });
    assert.equal(mSession.funcQueue[0].pc, 32, 'MUTANT KILLED: keydown ticked at input time!');

    // Mutant touch frame test: ticks twice on touch frame
    const { session: mTouchSession, host: mTouchHost } = setupShippedOpeningOp74(mutantSrc);
    await mTouchHost.routeRoP2LogicalTap(120, 200);
    mTouchHost.rop2GameSlice();
    await Promise.resolve();
    assert.notEqual(mTouchSession.funcQueue[0]?.pc, 32, 'MUTANT KILLED: touch frame ticked prematurely/twice!');
  }

  // 5. Killer check: Production-latch mutant (dropping touches via rop2SetTouchPoint => false) MUST FAIL
  {
    const { session: mTouchDropSession, host: mTouchDropHost, rop2KeyLatch: mTouchDropLatch } = setupShippedOpeningOp74(
      APP_SRC,
      { setTouchPoint: () => false }
    );
    await mTouchDropHost.routeRoP2LogicalTap(120, 200);
    assert.equal(mTouchDropLatch.touch, null, 'mutant dropped touch point');
    mTouchDropHost.rop2GameSlice();
    await Promise.resolve();
    // Under touch-drop mutant, popup is NOT dismissed and remains at PC 31 (byte 73)
    assert.notEqual(mTouchDropSession.popup, null, 'MUTANT KILLED: touch-drop mutant left popup open!');
    assert.equal(mTouchDropSession.funcQueue[0].pc, 31, 'MUTANT KILLED: touch-drop mutant did not advance PC!');
  }

  // 6. Production host wiring in src/app.js
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.match(
    appSrc,
    /popupDismiss\(\) \{\s*if \(typeof rop2\.session\.requestPopupDismiss === 'function'\) \{\s*rop2\.session\.requestPopupDismiss\(\(\) => true\);/,
    'src/app.js popupDismiss seam delegates to requestPopupDismiss'
  );
  assert.match(
    appSrc,
    /const livePopup = hashSnap\.wait === 'popup'[\s\S]{0,160}?hashSnap\.popup != null[\s\S]{0,80}?if \(livePopup\) \{\s*event\.preventDefault\(\);\s*event\.stopPropagation\(\);\s*canvas\.dataset\.rop2SoftkeyTap = `key:#:\$\{rop2Host\.acquisition\.handleKey\('#'\)/,
    'src/app.js keydown # routes a live popup to rop2Host.acquisition.handleKey (S11-03: pack-2 pending ack is not live)'
  );
  assert.match(
    appSrc,
    /else if \(snap\.wait === 'popup'\) verdict = mapped === 'OK' \? rop2Host\.acquisition\.handleKey\(mapped\) : 'consume-popup';/,
    'src/app.js keydown OK routes to rop2Host.acquisition.handleKey'
  );
  assert.match(
    appSrc,
    /if \(snap\.wait === 'popup'\) \{[\s\S]*?verdict = `popup:\$\{rop2Host\.acquisition\.handlePointer\(lx, ly\)/,
    'src/app.js touch routes popup tap to rop2Host.acquisition.handlePointer'
  );
});
