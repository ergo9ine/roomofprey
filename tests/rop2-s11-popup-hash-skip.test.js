/** S11-03 — a second '#' immediately after dismissing an item-acquisition
 *  popup must arm the native event skip in the same frame interval.
 *
 *  Native: `EventMgr_KeyPressed @0x3d29c` with `#` checks
 *  `EventMgr_isNtPopup @0x397ac` at 0x3d380; a live popup is retired at once
 *  by `EventMgr_closeEvtPopup @0x39780` (it writes -1 to type/argument
 *  immediately, 0x39794-0x3979c). The NEXT `#` before any Process/Render finds
 *  `[ev+0x16] == 0xff` (isNtPopup returns 0) and stores skip=1 at
 *  0x3d38c-0x3d398. `onHandleEvent @0x2e644` forwards every key straight to
 *  `MainFrame_KeyPressed @0x5b834` (0x2e66c-0x2e670), so no GameFrame latch
 *  serializes the two keys.
 *
 *  The port's `#` block routed on `wait === 'popup'` only. The first key
 *  leaves wait='popup' with popup=null until the scheduled acknowledgement
 *  tick, so the second key was swallowed by the acquisition adapter. This
 *  test runs the real app.js keydown listener (extracted) against a synthetic
 *  snapshot and asserts the routing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';
import { loadManifest } from '../src/resources/assets.js';
import { setSwitchEvent } from '../src/game/state.js';
import { createRoP2AcquisitionAdapter } from '../src/ui/rop2/host/acquisition.js';
import { createRoP2KeyLatch } from '../src/ui/rop2/keylatch.js';
import { rop2NativeKeyForBrowserKey, rop2KeyIntent } from '../src/ui/rop2/keys.js';
import { buildHostHarness, extractFunction } from './helpers/rop2-host-test-harness.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

/** The main pack-2 keydown listener (the one with the '#' skip arm). */
function keydownListenerSource() {
  const ast = parse(SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.object?.type === 'Identifier' && node.callee.object.name === 'document'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown'
      && (node.arguments?.[1]?.type === 'ArrowFunctionExpression' || node.arguments?.[1]?.type === 'FunctionExpression')) {
      const src = SOURCE.slice(node.arguments[1].start, node.arguments[1].end);
      if (src.includes('key:#:skip-pending')) found = src;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  if (!found) throw new Error('pack-2 keydown listener not found in src/app.js');
  return found;
}



function makeEnv({ packId, popup }) {
  const calls = { acquisition: 0, skip: 0 };
  const snap = { wait: 'popup', popup, queue: [], skipping: false, error: null, mapId: 0 };
  const scope = {
    rop2InputLive: () => true,
    rop2Host: {
      audio: { noteGesture() {} },
      acquisition: { handleKey() { calls.acquisition += 1; return 'dismiss'; } },
    },
    rop2MenuKeyConsumed: false,
    gate: { isCurrent: () => true },
    token: 1,
    rop2Menu: { isOpen: () => false },
    isEditableKeyTarget: () => false,
    rop2GameStarted: true,
    rop2: {
      dialogueInputBlocked: () => false,
      isScenePaintPending: () => false,
      session: { gamePack: { id: packId }, snapshot: () => snap },
    },
    rop2NativeKeyForBrowserKey: () => 0x23,
    rop2KeyIntent: () => '#',
    canvas: { dataset: {} },
    rop2WorldSaveModalInput: () => false,
    rop2Qm: { open: false },
    rop2QuickMenuArtBlocked: () => false,
    rop2QmNativeKeyForEvent: () => 0x23,
    rop2Mini: null,
    rop2MiniKeyForEvent: () => 0x23,
    rop2KeyLatch: { code: 0 },
    rop2GameFrameOwnsKeys: () => false,
    rop2MovieSkipArm: async () => { calls.skip += 1; return 'start-skip'; },
  };
  const listener = new Function('scope', 'event', `with (scope) { return (${keydownListenerSource()})(event); }`);
  const event = {
    key: '#', target: null,
    preventDefault() {}, stopPropagation() {},
  };
  return { calls, snap, run: () => listener(scope, event) };
}

test('guest words: the popup close is immediate and the next # stores skip=1', () => {
  assert.equal(branchTarget(0x3d380), 0x397ac, '# checks EventMgr_isNtPopup');
  assert.equal(branchTarget(0x3d388), 0x3d470, 'a live popup branches to closeEvtPopup');
  assert.equal(u32(0x39794), 0xe1c211b8, 'closeEvtPopup: strh -1 to [popup,#0x18] immediately');
  assert.equal(u32(0x3979c), 0xe5c21017, 'closeEvtPopup: strb -1 to [popup,#0x17] immediately');
  assert.equal(u32(0x3d398), 0x05c63017, 'the next # stores skip=1 at [ev+0x17]');
  assert.equal(u32(0x2e66c), 0xe1a00001, 'onHandleEvent event 2: mov r0,r1 (the supplied key)');
  assert.equal(branchTarget(0x2e670), 0x5b834, 'and branches straight to MainFrame_KeyPressed');
});

test('S11-03: after the popup retires, # arms the event skip (pack 2)', async () => {
  const env = makeEnv({ packId: 2, popup: null });
  env.run();
  await Promise.resolve();
  assert.equal(env.calls.skip, 1, 'the second # reaches rop2MovieSkipArm');
  assert.equal(env.calls.acquisition, 0, 'the retired popup does not swallow it');
});

test('S11-03: a live popup still owns # (pack 2)', () => {
  const env = makeEnv({ packId: 2, popup: { type: 0, itemId: 0 } });
  env.run();
  assert.equal(env.calls.acquisition, 1, 'the live acquisition popup dismisses');
  assert.equal(env.calls.skip, 0, 'and no skip is armed');
});

test('S11-03: pack 1 keeps its acknowledgement timing', () => {
  const env = makeEnv({ packId: 1, popup: null });
  env.run();
  assert.equal(env.calls.acquisition, 1, 'pack 1 still routes wait=popup to its adapter');
  assert.equal(env.calls.skip, 0, 'pack 1 never arms the pack-2 skip here');
});

test('guest words: EventMgr_movieSkip cases 0x1f/0x44/0x48/0x4a clear skip via EventMgr_stopSkip and return 0', () => {
  assert.equal(branchTarget(0x3ded8), 0x3b46c, 'EventMgr_tickMovie calls EventMgr_movieSkip while ev[0x17] != 0');
  assert.equal(branchTarget(0x3dee0), 0x3dd18, 'movieSkip returning 0 falls into the normal tickMovie switch');
  assert.equal(u32(0x3b488), 0x908ff103, 'EventMgr_movieSkip dispatches via jump table at 0x3b490');
  for (const op of [0x1f, 0x44, 0x48, 0x4a]) {
    assert.equal(branchTarget(0x3b490 + op * 4), 0x3b5d4, `movieSkip case 0x${op.toString(16)} branches to stopSkip arm`);
  }
  assert.equal(branchTarget(0x3b5d4), 0x3960c, 'stopSkip arm calls EventMgr_stopSkip');
  assert.equal(u32(0x3b5d8), 0xe3a00000, 'and returns 0 so tickMovie services the popup wait normally');
  // EventMgr_stopSkip @0x3960c only clears [ev+0x17] (never pauses GameFrame timer):
  assert.equal(u32(0x3961c), 0xe3a03000, 'EventMgr_stopSkip: mov r3, #0 @0x3961c');
  assert.equal(u32(0x39620), 0xe5c23017, 'EventMgr_stopSkip: strb r3, [r2, #0x17] @0x39620');
  assert.equal(u32(0x39624), 0xe12fff1e, 'EventMgr_stopSkip: bx lr @0x39624');
  // GameFrame_getCurRemainTime @0x43058 checks only [gf+0x28] (paused) and samples MC_knlCurrentTime @0x79b6c:
  assert.equal(u32(0x43060), 0xe5d03028, 'GameFrame_getCurRemainTime: ldrb r3, [r0, #0x28] @0x43060');
  assert.equal(u32(0x43068), 0xe3530000, 'GameFrame_getCurRemainTime: cmp r3, #0 @0x43068');
  assert.equal(branchTarget(0x4306c), 0x4308c, 'GameFrame_getCurRemainTime: beq unpaused arm @0x4308c');
  assert.equal(branchTarget(0x43094), 0x79b6c, 'GameFrame_getCurRemainTime: bl MC_knlCurrentTime @0x79b6c');
});

function setupShippedPopupHost({ target = 'coin' } = {}) {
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
  if (target === 'adjacent') {
    // Advance scene 0 opening honestly to its second popup (fn 25 op74 profileId=10 -> op72 keywordId=7)
    let seenPopups = 0;
    for (let guard = 0; guard < 2000; guard += 1) {
      if (session.wait === 'popup') {
        seenPopups += 1;
        if (seenPopups === 2) break;
        session.dismissPopup();
      } else if (session.wait === 'dialogue') {
        session.advanceDialogue();
      } else if (session.wait === 'select') {
        session.respondSelect(0);
      } else {
        session.tick(50);
      }
    }
  } else {
    // Drain scene 0 opening honestly to idle, then inspect hotspot 1 (fn 2 coin pickup op31 -> op69 -> op74)
    for (let guard = 0; guard < 2000 && !(session.wait === null && session.funcQueue.length === 0); guard += 1) {
      if (session.wait === 'dialogue') session.advanceDialogue();
      else if (session.wait === 'popup') session.dismissPopup();
      else if (session.wait === 'select') session.respondSelect(0);
      else session.tick(50);
    }
    assert.equal(session.inspect(1), true, 'hotspot 1 dispatches scene-0 coin event');
    for (let guard = 0; guard < 2000 && session.wait !== 'popup'; guard += 1) {
      if (session.wait === 'dialogue') session.advanceDialogue();
      else if (session.wait === 'select') session.respondSelect(0);
      else session.tick(50);
    }
  }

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
  const factory = buildHostHarness(SOURCE);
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

  const pressKey = (key) => host.onKeydown({
    key, target: null, preventDefault() {}, stopPropagation() {},
  });
  return { session, host, canvas, pressKey };
}

test('S11-03: real RoP2GameSession + production host on scene-0 coin popup: two # with zero ticks between clear skip on tick 1 and reach profile popup without wedging', async () => {
  // Control: single '#' dismisses coin popup (op31), tick 1 consumes ack and yields on op69, tick 2 opens profile popup (op74)
  const control = setupShippedPopupHost({ target: 'coin' });
  assert.equal(control.session.wait, 'popup');
  assert.equal(control.session.popup?.type, 0, 'scene 0 hotspot 1 opens item-0 coin popup');
  control.pressKey('#');
  control.host.rop2GameSlice();
  assert.equal(control.session.wait, 'yield', 'control tick 1 runs op69 and parks on yield');
  control.host.rop2GameSlice();
  assert.equal(control.session.wait, 'popup', 'control tick 2 reaches op74 profile popup');
  assert.equal(control.session.popup?.type, 3);

  // Double '#' (and 'Enter' + '#') with zero ticks between: second '#' arms skip,
  // tick 1 mirrors EventMgr_movieSkip @0x3b50c -> stopSkip + normal ack
  for (const firstKey of ['#', 'Enter']) {
    const run = setupShippedPopupHost({ target: 'coin' });
    run.pressKey(firstKey);
    assert.equal(run.session.popup, null, `${firstKey}: popup presentation cleared immediately`);
    assert.equal(run.session.hasPendingNativeWaitAck(), true, `${firstKey}: native wait ack pending`);
    assert.equal(run.session.skipping, false);

    run.pressKey('#');
    await Promise.resolve();
    assert.equal(run.session.skipping, true, `${firstKey}+#: second # arms skip before the next frame`);
    assert.equal(run.canvas.dataset.rop2DialogueState, 'skipping');

    run.host.rop2GameSlice();
    assert.equal(run.session.skipping, false, `${firstKey}+#: tick 1 clears skip via movieSkip case 0x1f`);
    assert.equal(run.session.hasPendingNativeWaitAck(), false, `${firstKey}+#: tick 1 consumes popup ack instead of wedging`);
    assert.equal(run.session.wait, 'yield', `${firstKey}+#: tick 1 advances through op69 without skip`);

    run.host.rop2GameSlice();
    assert.equal(run.session.wait, 'popup', `${firstKey}+#: tick 2 reaches the same op74 profile popup as control`);
    assert.deepEqual(run.session.popup, control.session.popup);
  }
});

test('S11-03: all four popup opcodes (op31/68/72/74) and adjacent popups clear skip without softlocking or stalling transition repaints', async () => {
  const popupCases = [
    { opcode: 31, operands: [0], expectedType: 0 },
    { opcode: 68, operands: [1, 1], expectedType: 1 },
    { opcode: 72, operands: [5, 2], expectedType: 2 },
    { opcode: 74, operands: [10], expectedType: 3 },
  ];
  for (const c of popupCases) {
    const fnHex = Buffer.from([c.opcode, ...c.operands, 69, 2, 1]).toString('hex');
    // Condition chunk 1: unconditional call to function chunk 0 ('00'); count=3 satisfies id < count-1 (@0x3f7a8)
    const session = new RoP2GameSession({
      maps: [{
        id: 0, imageId: 0,
        functions: { count: 1, chunks: [{ id: 0, hex: fnHex }] },
        conditions: { count: 3, chunks: [{ id: 0, hex: '' }, { id: 1, hex: '00' }, { id: 2, hex: '' }] },
        sprites: [],
      }],
      sprites: [],
      imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
      gamePack: ROP2_PACK,
      clearCount: 0,
    });
    session.loadMap(0);
    assert.equal(session.dispatchEvent(2, 1), true);
    assert.equal(session.popup?.type, c.expectedType, `op${c.opcode} opens popup`);
    session.requestPopupDismiss(() => true);
    session.setSkipEvent(true);
    session.tick(50);
    assert.equal(session.skipping, false, `op${c.opcode}: tickSkipping clears skip`);
    assert.equal(session.hasPendingNativeWaitAck(), false, `op${c.opcode}: ack consumed`);
    assert.equal(session.wait, 'yield', `op${c.opcode}: advanced to following op69`);
  }

  // Adjacent popups in shipped scene 0 opening (fn 25 op74 profileId=10 -> op72 keywordId=7):
  // rop2PrevWait is 'popup' before and after the slice, so syncRoP2SurfaceTransitions
  // must clear 'skipping' and repaint the newly opened op72 popup.
  const adj = setupShippedPopupHost({ target: 'adjacent' });
  assert.equal(adj.session.popup?.type, 3, 'scene 0 opening reaches op74 profile popup');
  let repaints = 0;
  const transScope = {
    rop2GameStarted: true,
    rop2PrevWait: 'popup',
    rop2RenderOwnedEventPending: false,
    rop2Mini: null,
    rop2: { session: adj.session },
    canvas: adj.canvas,
    rop2PublishWaitState() {},
    rop2RepaintAfterTap() { repaints += 1; return Promise.resolve(); },
  };
  const syncTransitions = new Function('scope', `with (scope) {
    ${extractFunction(SOURCE, 'syncRoP2SurfaceTransitions')}
    return syncRoP2SurfaceTransitions;
  }`)(transScope);

  adj.pressKey('#');
  adj.pressKey('#');
  await Promise.resolve();
  assert.equal(adj.session.skipping, true);
  assert.equal(adj.canvas.dataset.rop2DialogueState, 'skipping');

  adj.host.rop2GameSlice();
  syncTransitions();
  assert.equal(adj.session.skipping, false);
  assert.equal(adj.session.wait, 'popup', 'adjacent op72 keyword popup opened on tick 1');
  assert.equal(adj.session.popup?.type, 2);
  assert.equal(adj.canvas.dataset.rop2DialogueState, 'wait:popup', 'stale skipping state cleared');
  assert.equal(repaints, 1, 'transition repaint triggered for the adjacent popup');
});

function setupShippedScene31Keyword72Host() {
  const mapsPath = fs.existsSync(path.join(ROOT, 'public', 'assets2', 'maps.json'))
    ? path.join(ROOT, 'public', 'assets2', 'maps.json')
    : path.join(ROOT, '.analysis', 'rop2', 'assets', 'maps.json');
  const manifestPath = fs.existsSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'))
    ? path.join(ROOT, 'public', 'assets2', 'manifest.json')
    : path.join(ROOT, '.analysis', 'rop2', 'assets', 'manifest.json');
  const mapsJson = JSON.parse(fs.readFileSync(mapsPath, 'utf8'));
  const manifestJson = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const manifest = loadManifest(manifestJson);
  const imageDimensions = new Map();
  for (const record of manifestJson.records) {
    if (!record.name?.startsWith('mt/IMG_M_')) continue;
    const id = Number(record.name.slice('mt/IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = manifest.imageById.get((record.imageIds || [])[0]);
    if (first) imageDimensions.set(id, { w: first.width, h: first.height });
  }
  const scenario = loadRoP2Scenario(mapsJson);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });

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
  const host = buildHostHarness(SOURCE)(
    rop2, canvas, rop2KeyLatch, rop2Host, rop2Hud,
    { isOpen: () => false }, { open: false }, 0, () => false, { isCurrent: () => true }, 1,
    rop2NativeKeyForBrowserKey, rop2KeyIntent
  );
  rop2Host.acquisition = createRoP2AcquisitionAdapter({
    session: host.rop2Session,
    content: () => ({}),
  });
  rop2Host.acquisition.mount();

  const pressKey = (key) => host.onKeydown({
    key, target: null, preventDefault() {}, stopPropagation() {},
  });
  const drainToIdle = () => {
    for (let guard = 0; guard < 2000 && !(session.wait === null && session.funcQueue.length === 0); guard += 1) {
      if (session.wait === 'dialogue') session.advanceDialogue();
      else if (session.wait === 'popup') session.dismissPopup();
      else if (session.wait === 'select') session.respondSelect(0);
      host.rop2GameSlice(50);
    }
  };

  // Shipped Scene 29 -> Scene 43 -> Scene 31 entry: Scene 31 cond 0 arms an
  // unpaused 20-minute chapter timer (fn 3 op28[20] + op29[8,17]) and runs fn 0
  // to op72(72, 2) keyword popup followed by op48 title banner.
  session.loadMap(29);
  drainToIdle();
  setSwitchEvent(session.game, 116, 1);
  assert.equal(session.inspect(7), true, 'scene 29 hotspot 7 sets prerequisite switch 119');
  drainToIdle();
  assert.equal(session.inspect(2), true, 'scene 29 door dispatches fn 5 -> scene 43 -> scene 31');
  for (let guard = 0; guard < 2000; guard += 1) {
    if (session.mapId === 31 && session.wait === 'popup' && session.popup?.keywordId === 72) break;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else host.rop2GameSlice(50);
  }
  assert.equal(session.mapId, 31, 'reached shipped scene 31');
  assert.equal(session.wait, 'popup');
  assert.equal(session.popup?.keywordId, 72, 'parked on scene 31 keyword 72 popup');
  assert.equal(session.game.timer2.limitMs, 1200000, '20-minute chapter timer armed');
  assert.equal(session.game.timer2.paused, false, 'chapter timer is running unpaused');
  assert.equal(session.game.timer2.elapsedMs, 12250, 'elapsed chapter time is 12250ms at keyword 72');

  return { session, host, canvas, pressKey };
}

test('S11-03: shipped Scene 29->43->31 running-timer keyword 72 popup charges the full admitted interval on double-# stopSkip frames', async () => {
  // Native: EventMgr_movieSkip @0x3b5b0 (case 0x48) -> @0x3b5d4 calls
  // EventMgr_stopSkip @0x3960c (clearing only [ev+0x17] @0x39620) and returns 0;
  // GameFrame_getCurRemainTime @0x43058 computes (start + limit) - banked - now
  // via MC_knlCurrentTime @0x79b6c regardless of skip. Both single '#' and
  // double '#' advance elapsed 12250 -> 12300 (50ms) or 12250 -> 12750 (500ms).
  for (const sliceMs of [50, 500]) {
    const expectedAfterSlice = 12250 + sliceMs;
    const expectedAtIdle = expectedAfterSlice + 1300;

    const control = setupShippedScene31Keyword72Host();
    control.pressKey('#');
    control.host.rop2GameSlice(sliceMs);
    assert.equal(control.session.skipping, false);
    assert.equal(control.session.wait, 'title', `single # (${sliceMs}ms): advances to op48 title wait`);
    assert.equal(control.session.game.timer2.elapsedMs, expectedAfterSlice,
      `single # (${sliceMs}ms): accrues ${sliceMs}ms onto unpaused chapter timer`);
    const controlQueue = control.session.snapshot().queue;
    for (let guard = 0; guard < 100 && !(control.session.wait === null && control.session.funcQueue.length === 0); guard += 1) {
      control.host.rop2GameSlice(50);
    }
    assert.equal(control.session.game.timer2.elapsedMs, expectedAtIdle,
      `single # (${sliceMs}ms): reaches idle at ${expectedAtIdle}ms`);

    for (const firstKey of ['#', 'Enter']) {
      const run = setupShippedScene31Keyword72Host();
      run.pressKey(firstKey);
      run.pressKey('#');
      await Promise.resolve();
      assert.equal(run.session.skipping, true, `${firstKey}+# (${sliceMs}ms): skip armed before slice`);

      run.host.rop2GameSlice(sliceMs);
      assert.equal(run.session.skipping, false, `${firstKey}+# (${sliceMs}ms): stopSkip clears skip`);
      assert.equal(run.session.wait, 'title', `${firstKey}+# (${sliceMs}ms): reaches identical title wait`);
      assert.deepEqual(run.session.snapshot().queue, controlQueue, `${firstKey}+# (${sliceMs}ms): reaches identical queue`);
      assert.equal(run.session.game.timer2.elapsedMs, expectedAfterSlice,
        `${firstKey}+# (${sliceMs}ms): charges full ${sliceMs}ms chapter-timer interval`);

      for (let guard = 0; guard < 100 && !(run.session.wait === null && run.session.funcQueue.length === 0); guard += 1) {
        run.host.rop2GameSlice(50);
      }
      assert.equal(run.session.game.timer2.elapsedMs, expectedAtIdle,
        `${firstKey}+# (${sliceMs}ms): matches control ${expectedAtIdle}ms at idle`);
    }
  }
});

test('S11-03: popup and yield stopSkip arms for op31/68/72/74 charge chapter time while non-popup skip waits remain neutral', () => {
  const makeTimerSession = (fnBytes) => {
    const fnHex = Buffer.from([28, 20, ...fnBytes]).toString('hex');
    const session = new RoP2GameSession({
      maps: [{
        id: 0, imageId: 0,
        functions: { count: 1, chunks: [{ id: 0, hex: fnHex }] },
        conditions: { count: 3, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '' }, { id: 2, hex: '' }] },
        sprites: [],
      }],
      sprites: [],
      imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
      gamePack: ROP2_PACK,
      clearCount: 0,
    });
    session.loadMap(0);
    assert.equal(session.game.timer2.limitMs, 1200000);
    assert.equal(session.game.timer2.paused, false);
    return session;
  };

  // Popup stopSkip cases (op31/68/72/74) with active unpaused chapter timer:
  const popupCases = [
    { label: 'op31 popup', bytes: [31, 0, 69, 2, 1] },
    { label: 'op68 popup', bytes: [68, 1, 1, 69, 2, 1] },
    { label: 'op72 popup', bytes: [72, 5, 2, 69, 2, 1] },
    { label: 'op74 popup', bytes: [74, 10, 69, 2, 1] },
  ];
  for (const c of popupCases) {
    for (const dt of [50, 500]) {
      const s = makeTimerSession(c.bytes);
      assert.equal(s.wait, 'popup', `${c.label}: parked on popup`);
      s.requestPopupDismiss(() => true);
      s.setSkipEvent(true);
      s.tick(dt);
      assert.equal(s.skipping, false, `${c.label} (${dt}ms): clears skip`);
      assert.equal(s.wait, 'yield', `${c.label} (${dt}ms): advances to op69 yield`);
      assert.equal(s.game.timer2.elapsedMs, dt, `${c.label} (${dt}ms): charges full ${dt}ms`);
    }
  }

  // Yield stopSkip cases (op31 out-of-range item, non-popping op68/72, duplicate op74):
  const yieldCases = [
    { label: 'op31 yield (item > 199)', bytes: [31, 200, 69, 2, 1], prepPopup: false },
    { label: 'op68 yield (non-popup val)', bytes: [68, 1, 2, 69, 2, 1], prepPopup: false },
    { label: 'op72 yield (non-popup val)', bytes: [72, 5, 1, 69, 2, 1], prepPopup: false },
    { label: 'op74 yield (already acquired)', bytes: [74, 10, 74, 10, 69, 2, 1], prepPopup: true },
  ];
  for (const c of yieldCases) {
    for (const dt of [50, 500]) {
      const s = makeTimerSession(c.bytes);
      let baseElapsed = 0;
      if (c.prepPopup) {
        assert.equal(s.wait, 'popup');
        s.dismissPopup();
        s.tick(50);
        baseElapsed = 50;
      }
      assert.equal(s.wait, 'yield', `${c.label}: parked on yield`);
      s.setSkipEvent(true);
      s.tick(dt);
      assert.equal(s.skipping, false, `${c.label} (${dt}ms): clears skip via movieSkip stopSkip`);
      assert.equal(s.wait, 'yield', `${c.label} (${dt}ms): advances to following op69 yield`);
      assert.equal(s.game.timer2.elapsedMs, baseElapsed + dt, `${c.label} (${dt}ms): charges full ${dt}ms`);
    }
  }

  // Non-stopSkip waits (e.g. op69 yield) keep skip armed while real frame intervals still accrue (S02-V02 @0x43058; synthetic 0ms skip-drive ticks charge 0):
  const neutral = makeTimerSession([69, 1, 1, 69, 2, 1]);
  assert.equal(neutral.wait, 'yield');
  neutral.setSkipEvent(true);
  neutral.tick(0);
  assert.equal(neutral.skipping, true, 'op69 yield keeps skip armed across synthetic 0ms tick');
  assert.equal(neutral.game.timer2.elapsedMs, 0, 'synthetic 0ms skip tick charges 0ms');
  const realSkip = makeTimerSession([69, 1, 1, 69, 2, 1]);
  assert.equal(realSkip.wait, 'yield');
  realSkip.setSkipEvent(true);
  realSkip.tick(50);
  assert.equal(realSkip.skipping, true, 'op69 yield keeps skip armed');
  assert.equal(realSkip.game.timer2.elapsedMs, 50, 'real 50ms skip frame charges wall time (@0x43058, S02-V02)');
});
