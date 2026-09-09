import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { dismissAcquisition, isRoomIdle } from '../src/game/player-actions.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { acquisitionIdentityOf, popupAckStillValid } from '../src/ui/native-acquisition.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

// Original evidence, not a fresh guest invocation or pixel-parity claim:
// APK fecceae0de26bc20aa2b3c7ab46bab2066c5101f3c8cd19905bbe91254d0e70c,
// guest efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930.
// Frozen 39-owner ACK cause summary c3ad3b759f4e19905940ff753dc58bb5d781f0175b70c36ad0d2551cb676f987:
// native key 53 closes the descriptor, then one scheduled Render owns the
// pump; the retiring event returns without replacing the old framebuffer.
// Saved types 0/2 are observed; type 1 shares the ELF isNtPopup predicate.
// Synthetic bytecode below exercises those boundaries, not a route replay.
const closeBytes = Buffer.from('1c309fe51c209fe50010e0e303308fe0022093e71e10c2e51c10c2e51d10c2e51eff2fe1c011040064030000', 'hex');
const isNtBytes = Buffer.from('1c309fe51c209fe503308fe0022093e71c00d2e5020050e30000a0830100a0931eff2fe19811040064030000', 'hex');
const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
const appSource = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const quickSaveRetryMs = Number(appSource.match(/^const QUICKSAVE_RETRY_MS = (\d+);/m)?.[1]);
assert.ok(Number.isFinite(quickSaveRetryMs), 'actual quicksave cadence constant must remain explicit');
const hostSource = extractHostFunctions(appSource, [
  'dismissPopupOfType', 'advanceInput', 'gameStep', 'frameLoop', 'nextTickAnchor',
  'isEditableKeyTarget', 'keyActionFor', 'quickSaveRetryDue',
  'nativeTitleReturnOwnsInput', 'processNativeTitleReturn', 'pendingQuickSaveIsCurrent', 'gameTouchClock',
  'currentNativeCursorOwner',
]).source;
const plain = value => JSON.parse(JSON.stringify(value));
const commands = { 0: [23, 0], 1: [53, 0, 1], 2: [56, 0, 2] };

function map(id, command = []) {
  return { id, imageId: 0, musicId: 0, doors: [], sprites: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: Buffer.from(command).toString('hex') }] },
    strings: { entries: [{ id: 7, text: 'NEXT BODY' }, { id: 8, text: 'YES' }, { id: 9, text: 'NO' }] } };
}

function fixture(type = 0, tail = []) {
  const s = new GameSession({ mapsJson: { maps: [map(900, [...commands[type], ...tail]), map(2, [14, 5])] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 320 } },
    nativeRandom: createPack1NativeRandom() });
  s.loadMap(900);
  assert.equal(s.snapshot().error, null);
  assert.equal(s.wait, 'popup');
  assert.equal(s.popup.type, type);
  s.drainEffects();
  return s;
}

function countPump(s) {
  const original = s.pump;
  let calls = 0;
  s.pump = function (...args) { calls++; return original.apply(this, args); };
  return () => calls;
}

// Actual app functions and actual VM/facade; display, sound, timer and RAF
// are counting I/O doubles. A paint count is only a host dispatch receipt,
// never a real Canvas/native surface or a causal pixel-parity certificate.
function makeHost(s = fixture(), { queued = false } = {}) {
  const paints = [], actions = [], notices = [], effects = [], counts = { chrome: 0, raf: 0, timer: 0 };
  const c = {
    session: s, catalogs, request: 1, gate: { isCurrent: token => token === c.request },
    acquisitionIdentityOf, popupAckStillValid, dismissAcquisition, isRoomIdle,
    GAME_PACK: { id: 1 },
    screen: 'game', halt: null, paused: false, mg: null, appHidden: false, INSPECT: false,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false, isPainting: () => false, repaint: () => Promise.resolve() },
    paintOwner: { busy: () => false }, quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    sessionPopupSeq: 0, lastSnap: s.snapshot(), gameFrame: 10, lastPanelSig: 'before',
    pageIndex: 2, revealShown: 3, pagesCache: { key: 'previous', pages: [] }, lastDialogueKey: 'old',
    lastMapId: 900, pendingActions: [], portraits: { reset() {} },
    notify: message => notices.push(message), syncChrome: () => { counts.chrome++; },
    syncPlacedBank() {}, ensureTrack() {}, trackKeyFor: () => null, consumeEntryEffects() {},
    dialogueKeyOf: () => null, mapTitleText: () => null, processEffects: value => effects.push(...value),
    tickDialogueReveal: () => { throw new Error('newborn textbox must not be serviced in its birth tick'); },
    syncChoiceOwner: () => null, mountMinigame: () => { throw new Error('newborn mini yield must not mount in this tick'); },
    timerRun: { running: false, remainingMs: 0 }, resumeTimer() {},
    pauseWithBoundary: error => { throw error; }, wrapHalt: error => new Error(error?.message),
    renderGame: token => paints.push({ token, gameFrame: c.gameFrame, snapshot: plain(c.lastSnap) }),
    runAction: (_label, action) => { if (queued) actions.push(action); else action(c.request); },
    requestAnimationFrame: () => { counts.raf++; }, gameTickMs: 55, lastTick: 100, lastPlaytimeTick: 100,
    playtimeMs: 0, lastMenuTick: 0, lastQuickRetry: 0, MENU_CADENCE_MS: 50, QUICKSAVE_RETRY_MS: quickSaveRetryMs,
    tickTimer: () => { counts.timer++; },
    document: { activeElement: null },
    // frameLoop's title-return owner and renderGame's menu-return guard: absent in a fresh Pack1 run.
    pendingNativeTitleReturn: null, menuRepaintWanted: null, quickSaveState: null,
    pendingRoomTimerResume: null, pendingNativeMenuOpen: null, pendingNativeQuickSave: null, secondary: null,
    nativeCursorOwner: null, retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 0,
    pendingCheckpointPlaytimeResume: null, serviceNativeMapBgm() {}, audioOwner: { markNativeRoomReturn() {} }, // sound is a counting double here
  };
  vm.createContext(c);
  vm.runInContext(hostSource, c);
  let hostNow = 100;
  const rawFrameLoop = c.frameLoop;
  c.gameTouchClock = () => hostNow;
  c.frameLoop = now => { hostNow = now ?? hostNow; return rawFrameLoop(now); };
  return { c, s, paints, actions, notices, effects, counts };
}

test('ELF-derived close descriptor is three ff writes, no pump; ordinary types are unsigned 0..2', () => {
  assert.equal(createHash('sha256').update(closeBytes).digest('hex'), '0886c6da9b15a4268c106e8e78df6eed38f352ecc4ac526f8d48394e521a4053');
  assert.deepEqual([8, 20, 24, 28, 32].map(offset => closeBytes.readUInt32LE(offset)),
    [0xe3e01000, 0xe5c2101e, 0xe5c2101c, 0xe5c2101d, 0xe12fff1e]);
  assert.equal([...Array(9).keys()].some(i => (closeBytes.readUInt32LE(i * 4) >>> 24) === 0xeb), false);
  assert.deepEqual([16, 20, 24, 28].map(offset => isNtBytes.readUInt32LE(offset)),
    [0xe5d2001c, 0xe3500002, 0x83a00000, 0x93a00001]);
});

for (const type of [0, 1, 2]) {
  test(`type ${type}: actual facade closes descriptor now, retaining wait/queue until one tick`, () => {
    const s = fixture(type, [14, 4]), pumpCalls = countPump(s);
    const popup = s.popup, head = s.funcQueue[0], pc = head.pc, state = plain(s.snapshot().switches);
    const detail = dismissAcquisition(s, catalogs, type, { nativeOwner: () => true });
    assert.ok(detail.heading.length > 0 && detail.subject.length > 0);
    assert.equal(s.popup, null); assert.equal(s.wait, 'popup');
    assert.equal(s.funcQueue[0], head); assert.equal(head.pc, pc);
    assert.equal(s.nativeWaitAck.owner, popup); assert.equal(s.hasPendingNativeWaitAck(), true);
    assert.deepEqual(plain(s.snapshot().switches), state); assert.equal(pumpCalls(), 0);
    s.didRender(); assert.equal(pumpCalls(), 0); assert.equal(s.wait, 'popup');
    s.tick();
    assert.equal(pumpCalls(), 1); assert.equal(s.hasPendingNativeWaitAck(), false);
    assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 4, 'new delay is not decremented by its creation tick');
    s.tick(); assert.equal(s.delayTicks, 3); assert.equal(pumpCalls(), 1);
  });

  test(`type ${type}: actual app ACK and microtask flush do not reset phase/pump/paint`, async () => {
    const h = makeHost(fixture(type)), pumpCalls = countPump(h.s);
    const head = h.s.funcQueue[0], pc = head.pc;
    const rawKey = h.c.keyActionFor({ key: '5', code: 'Digit5' });
    assert.equal(rawKey.action, 'confirm'); assert.equal(rawKey.allowRepeat, false);
    h.c.advanceInput();
    assert.equal(h.s.popup, null); assert.equal(h.s.wait, 'popup');
    assert.equal(h.s.funcQueue[0], head); assert.equal(head.pc, pc);
    assert.equal(h.c.gameFrame, 10); assert.equal(h.c.sessionPopupSeq, 1);
    assert.equal(h.c.pageIndex, 2); assert.equal(h.c.revealShown, 3);
    assert.equal(pumpCalls(), 0); assert.equal(h.paints.length, 0);
    h.c.advanceInput(); h.c.dismissPopupOfType(type); // duplicate ACK cannot advance the next owner
    await Promise.resolve();
    assert.equal(pumpCalls(), 0); assert.equal(h.paints.length, 0); assert.equal(h.counts.raf, 0);
    assert.equal(h.c.sessionPopupSeq, 1); assert.equal(h.notices.length, 0, 'S06-V03: pack-1 dismiss announces nothing');
    h.c.frameLoop(155); // one existing scheduled period, not an ACK-injected tick
    assert.equal(pumpCalls(), 1); assert.equal(isRoomIdle(h.s.snapshot()), true);
    assert.equal(h.c.gameFrame, 0); assert.equal(h.paints.length, 0, 'retiring event does not dispatch a room paint');
    h.c.frameLoop(210);
    assert.equal(h.c.gameFrame, 1); assert.equal(h.paints.length, 1);
    assert.equal(h.paints[0].snapshot.wait, null);
  });
}

for (const [name, tail, expectedWait, after] of [
  ['delay', [14, 4], 'delay', s => assert.equal(s.delayTicks, 4)],
  ['dialogue', [37, 255, 7], 'dialogue', s => assert.equal(s.dialogue.textId, 7)],
  ['map yield', [25, 2], 'yield', s => { assert.equal(s.mapId, 900); assert.equal(s.pendingMapId, 2); assert.equal(s.pendingLoader, null); }],
  ['minigame yield', [19, 0], 'yieldTo', s => assert.deepEqual(s.yieldTo, { op: 19, id: 0 })],
  ['choice', [51, 7, 8, 9, 3, 4], 'select', s => { assert.equal(s.select.confirmed, false); assert.equal(s.select.options.length, 2); }],
]) {
  test(`pending popup ACK pumps once but does not additionally service newborn ${name}`, () => {
    const s = fixture(0, tail), pumpCalls = countPump(s);
    s.requestPopupDismiss(() => true); s.tick();
    assert.equal(s.wait, expectedWait); assert.equal(pumpCalls(), 1); assert.equal(s.popup, null); after(s);
  });
}

test('actual incidental renderGame rejects pending popup before scene/paint acquisition', async () => {
  const s = fixture(); s.requestPopupDismiss(() => true);
  const forbidden = () => { throw new Error('pending ACK must not reach paint preparation'); };
  const c = { session: s, buildSceneState: forbidden, paintOwner: { begin: forbidden }, pauseWithBoundary: forbidden,
    nativeTitleReturnOwnsInput: () => false, menuRepaintWanted: null, nativeMenu: { isOpen: () => false } };
  vm.createContext(c);
  vm.runInContext(extractHostFunctions(appSource, ['renderGame']).source, c);
  assert.equal(await c.renderGame(1), undefined);
  assert.equal(s.wait, 'popup'); assert.equal(s.hasPendingNativeWaitAck(), true);
});

for (const kind of ['request', 'gate', 'session']) {
  test(`actual app pending ACK does not commit after ${kind} owner replacement`, () => {
    const h = makeHost(fixture(0, [14, 4])), oldSession = h.s, popup = oldSession.popup, pumpCalls = countPump(oldSession);
    h.c.advanceInput();
    if (kind === 'request') h.c.request = 2;
    if (kind === 'gate') h.c.gate.isCurrent = () => false;
    if (kind === 'session') h.c.session = fixture(0, [14, 7]);
    oldSession.tick();
    assert.equal(pumpCalls(), 0); assert.equal(oldSession.hasPendingNativeWaitAck(), false);
    assert.equal(oldSession.wait, 'popup'); assert.equal(oldSession.popup, popup, 'guard cancellation restores only the old closed descriptor');
    assert.equal(oldSession.delayTicks, 0); assert.equal(h.paints.length, 0);
    if (kind === 'session') { assert.equal(h.c.session.popup.type, 0); assert.equal(h.c.session.hasPendingNativeWaitAck(), false); }
  });
}

test('queued app ACK rejects session/request/gate replacement and an equal-id later popup sequence', () => {
  for (const change of ['session', 'sequence', 'request', 'gate']) {
    const h = makeHost(fixture(), { queued: true });
    h.c.dismissPopupOfType(0); assert.equal(h.actions.length, 1);
    if (change === 'session') h.c.session = fixture();
    if (change === 'sequence') h.c.sessionPopupSeq++;
    if (change === 'request') h.c.request = 2;
    if (change === 'gate') h.c.gate.isCurrent = () => false;
    h.actions[0](h.c.request);
    assert.notEqual(h.c.session.popup, null, change);
    assert.equal(h.c.session.popup.type, 0, change); assert.equal(h.c.session.hasPendingNativeWaitAck(), false, change);
    assert.equal(h.notices.length, 0); assert.equal(h.paints.length, 0);
  }
});

test('a legitimate same-owner queued ACK still reserves once and waits for the natural tick', () => {
  for (const queue of ['popup-action', 'paint-busy']) {
    const h = makeHost(fixture(), { queued: queue === 'popup-action' }), pumpCalls = countPump(h.s);
    if (queue === 'popup-action') {
      h.c.dismissPopupOfType(0);
      assert.equal(h.actions.length, 1); assert.equal(h.s.popup.type, 0);
      h.actions[0](1); h.actions[0](1);
    } else {
      h.c.paintOwner.busy = () => true; h.c.advanceInput();
      assert.equal(h.c.pendingActions.length, 1); assert.equal(h.s.popup.type, 0);
      h.c.paintOwner.busy = () => false; h.c.pendingActions.shift().thunk(1);
    }
    assert.equal(h.s.popup, null); assert.equal(h.s.wait, 'popup');
    assert.equal(h.s.hasPendingNativeWaitAck(), true); assert.equal(h.c.sessionPopupSeq, 1);
    assert.equal(pumpCalls(), 0); assert.equal(h.paints.length, 0); assert.equal(h.c.gameFrame, 10);
    h.c.frameLoop(155);
    assert.equal(pumpCalls(), 1); assert.equal(isRoomIdle(h.s.snapshot()), true);
    assert.equal(h.paints.length, 0); assert.equal(h.c.gameFrame, 0);
  }
});

test('pending ACK rejects a changed queue head, even if its id/pc are identical', () => {
  const s = fixture(0, [14, 4]), pumpCalls = countPump(s), original = s.funcQueue[0];
  s.requestPopupDismiss(() => true);
  s.funcQueue[0] = { ...original };
  s.tick();
  assert.equal(pumpCalls(), 0); assert.equal(s.hasPendingNativeWaitAck(), false);
  assert.equal(s.wait, 'popup'); assert.equal(s.popup, null, 'cancellation must not resurrect the obsolete descriptor into a replaced owner');
});

test('stale latch never restores or consumes a replaced descriptor or different wait', () => {
  for (const change of ['equal-id-popup', 'different-popup', 'delay']) {
    const s = fixture(), popup = s.popup, pumpCalls = countPump(s);
    s.requestPopupDismiss(() => true);
    // Synthetic owner-replacement projections, not a native input replay.
    const replacement = { ...popup, itemId: change === 'different-popup' ? 1 : popup.itemId };
    if (change === 'delay') { s.wait = 'delay'; s.delayTicks = 4; }
    else s.popup = replacement;
    s.tick();
    assert.equal(s.hasPendingNativeWaitAck(), false); assert.equal(pumpCalls(), 0);
    if (change === 'delay') { assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 3); assert.equal(s.popup, null); }
    else { assert.equal(s.wait, 'popup'); assert.equal(s.popup, replacement); assert.notEqual(s.popup, popup); }
  }
});

test('actual map initializer invalidates ACK without consuming a destination delay', () => {
  const s = fixture(0, [14, 4]); s.requestPopupDismiss(() => true);
  // Synthetic map lifecycle seam, not an input permitted while a popup waits.
  s.enterMap(2);
  assert.equal(s.hasPendingNativeWaitAck(), false); assert.equal(s.popup, null);
  assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 5);
  s.tick(); assert.equal(s.delayTicks, 4);
});

test('paint-busy advance thunk cannot retarget a new session/request or equal-id popup object', () => {
  for (const change of ['session', 'request', 'popup']) {
    const h = makeHost(fixture(0, [23, 0]));
    h.c.paintOwner.busy = () => true;
    h.c.advanceInput();
    assert.equal(h.c.pendingActions.length, 1); assert.equal(h.s.hasPendingNativeWaitAck(), false);
    const originalPopup = h.s.popup;
    if (change === 'session') h.c.session = fixture();
    if (change === 'request') h.c.request = 2;
    if (change === 'popup') {
      h.s.dismissPopup(); // explicit direct-API negative control creates a new equal-id descriptor
      assert.notEqual(h.s.popup, originalPopup); assert.equal(h.s.popup.itemId, originalPopup.itemId);
    }
    h.c.paintOwner.busy = () => false;
    h.c.pendingActions.shift().thunk(h.c.request);
    assert.notEqual(h.c.session.popup, null, change);
    assert.equal(h.c.session.hasPendingNativeWaitAck(), false, change);
    assert.equal(h.c.sessionPopupSeq, 0, change); assert.equal(h.paints.length, 0, change);
  }
});

test('didRender, early RAF and paint/hidden/modal holds cannot consume an ACK', () => {
  for (const hold of ['early', 'paint', 'hidden', 'pause', 'minimap', 'quicksave']) {
    const h = makeHost(), pumpCalls = countPump(h.s);
    h.c.advanceInput(); h.s.didRender();
    if (hold === 'paint') h.c.paintOwner.busy = () => true;
    if (hold === 'hidden') h.c.appHidden = true;
    if (hold === 'pause') h.c.paused = true;
    if (hold === 'minimap') h.c.minimapController.isOpen = () => true;
    if (hold === 'quicksave') h.c.quickSaveOwnsInput = () => true;
    h.c.frameLoop(hold === 'early' ? 154 : 155);
    assert.equal(pumpCalls(), 0, hold); assert.equal(h.s.wait, 'popup', hold);
    assert.equal(h.s.hasPendingNativeWaitAck(), true, hold); assert.equal(h.paints.length, 0, hold);
  }
});

test('public direct dismissal remains immediate; native requests require a guard and Pack1', () => {
  const s = fixture(0, [14, 4]), pumpCalls = countPump(s);
  dismissAcquisition(s, catalogs, 0);
  assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 4); assert.equal(pumpCalls(), 1);
  assert.equal(s.hasPendingNativeWaitAck(), false);
  const guarded = fixture();
  assert.throws(() => guarded.requestPopupDismiss(), /owner guard/);
  assert.equal(guarded.requestPopupDismiss(() => false), false); assert.equal(guarded.popup.type, 0);
  // Admission-only scope controls, not an assertion of another APK's behavior.
  const pack2 = fixture(0, [14, 4]); pack2.gamePack = { ...pack2.gamePack, id: 2 };
  assert.equal(pack2.requestPopupDismiss(() => true), true);
  for (const id of [3, 4]) {
    const other = fixture(0, [14, 4]); other.gamePack = { ...other.gamePack, id };
    assert.throws(() => other.requestPopupDismiss(() => true), /Pack1/);
    assert.equal(other.popup.type, 0); assert.equal(other.hasPendingNativeWaitAck(), false);
    dismissAcquisition(other, catalogs, 0);
    assert.equal(other.wait, 'delay'); assert.equal(other.delayTicks, 4);
  }
});

test('type5/6 descriptors are not acquisition identities or validated acquisition ACKs', () => {
  for (const type of [5, 6]) {
    const s = fixture(); s.popup = { ...s.popup, type };
    const before = s.popup;
    assert.equal(acquisitionIdentityOf(before), null);
    assert.throws(() => dismissAcquisition(s, catalogs, type, { nativeOwner: () => true }), /unknown popup type/);
    assert.throws(() => s.requestPopupDismiss(() => true), /popup type/);
    assert.equal(s.popup, before); assert.equal(s.wait, 'popup'); assert.equal(s.hasPendingNativeWaitAck(), false);
  }
});

test('wrong facade type cannot close a live descriptor or enqueue a native ACK', () => {
  const s = fixture(2), popup = s.popup;
  assert.throws(() => dismissAcquisition(s, catalogs, 0, { nativeOwner: () => true }), /not 0/);
  assert.equal(s.popup, popup); assert.equal(s.hasPendingNativeWaitAck(), false);
});

test('duplicate native request cannot replace the captured descriptor/guard', () => {
  const s = fixture(0, [14, 4]);
  const guard = () => true;
  assert.equal(s.requestPopupDismiss(guard), true);
  const ack = s.nativeWaitAck;
  assert.equal(s.requestPopupDismiss(() => false), false);
  assert.equal(s.nativeWaitAck, ack); assert.equal(s.nativeWaitAck.isCurrentOwner, guard);
  s.tick(); assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 4);
});
