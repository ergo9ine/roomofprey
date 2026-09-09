// Approved ROP1-B116 (S02-V01, round 10): confirming an inspection on the
// gas-expiry paint must not permanently drop timeout event 11.
//
// Native ground truth (libroomofprey1.arm32):
// - GameFrame_Render (0x3dad4): 0x3daf0 calls Map_drawMap (0x4f71c), whose
//   Cursor_drawCursor (0x30a98) finishes the 4-frame confirmation (c/_SPR_C_0)
//   via Cursor_doingOkKey (0x309e4), then GameFrame_Render unconditionally
//   tail-calls GameFrame_drawTimer(0) (0x3d240) at 0x3db04..0x3db0c.
// - Cursor_doingOkKey (0x309e4): 0x30a10 reads the collision-selected event,
//   0x30a20 calls EventMgr_OnEventMsgOkKey (0x394e8) installing EventMgr, and
//   0x30a44 tail-calls GameFrame_TimerPause(1) (0x3d0cc).
// - GameFrame_drawTimer (0x3d240): when elapsed >= limit, 0x3d620..0x3d62c
//   sets switch event 110 and calls GameFrame_TimerOff (0x3d1e8), then
//   0x3d63c..0x3d64c calls EventMgr_checkAndDoEvent(-1, 11) (0x3943c).
// - EventMgr_checkEvent (0x392a8): 0x392e4..0x392f4 rejects when
//   _curScrToken.end != 0 before evaluating conditions, permanently losing
//   event 11 in the APK once the blocking inspection finishes.
// - Approved ROP1-B116 keeps native confirmation -> timer order on that Render
//   (setting bit 110 and disarming the clocks while the inspection runs), holds
//   event 11 pending in Pack 1, and dispatches event 11 as soon as the blocking
//   event finishes (unless opcode 22 rearms/disarms or terminal GameOver runs).

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent } from '../src/game/state.js';
import { createProfile, getSwitchEnd, importProfile } from '../src/game/profile.js';
import { hitTestHudBottom } from '../src/render/native-hud.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { loadDialogueChoiceModules } from '../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import {
  catalogCharacterData,
  extractRoomHost,
  makeRoomHost,
  makeRecordingRenderer,
} from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import * as rendererModule from '../src/render/renderer.js';
import * as cursorModule from '../src/render/native-cursor.js';
import * as catalogModule from '../src/resources/catalogs.js';

async function loadTrackedRoomModules(repoRoot) {
  const m = await loadDialogueChoiceModules(repoRoot);
  m.renderer = rendererModule;
  m.cursor = cursorModule;
  m.catalog = catalogModule;
  m.spritesJson = JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/sprites.json'), 'utf8'));
  m.catalogs = m.catalog.loadCatalogs(JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/catalogs.json'), 'utf8')));
  const rawManifest = JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/manifest.json'), 'utf8'));
  const imageDimensions = {};
  for (const r of rawManifest.records.filter((rec) => rec.name?.startsWith('mt/_IMG_M_'))) {
    const im = rawManifest.images.find((i) => i.id === r.imageIds[0]);
    imageDimensions[Number(r.name.slice(10))] = { w: im.width, h: im.height };
  }
  imageDimensions[23] = { ...imageDimensions[18] };
  m.originalContext = {
    mapsJson: m.mapsJson,
    spritesJson: m.spritesJson,
    imageDimensions,
    characterData: catalogCharacterData(m),
  };
  return m;
}

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const modules = await loadTrackedRoomModules(root);
const roomHost = extractRoomHost(source);
const extraHostSource = extractHostFunctions(source, [
  'createPaintOwner', 'createPlacedSpriteTracker', 'syncPlacedBank', 'renderGame',
  'currentNativeCursorOwner', 'queueNativeWorldPoint', 'consumeNativeWorldPoint',
  'processNativeCursorInput', 'syncNativeCursorMovementMode', 'nativeCursorPaintReceipt',
  'finishNativeCursorPaint', 'confirmAt', 'consumeEntryEffects', 'moveSessionCursor',
  'tapUsesItem', 'shouldPauseTimerOnConfirm', 'advanceInput',
  'frameLoop', 'nextTickAnchor', 'startTimer', 'stopTimer', 'pauseTimer', 'resumeTimer',
  'shouldResumeTimer', 'timerRemainingMs', 'tickTimer', 'finishNativeRoomTimerPaint',
  'gameTouchClock', 'pendingQuickSaveIsCurrent', 'processQuickSaveOpen',
  'nativeTitleReturnOwnsInput', 'processNativeTitleReturn',
]).source;
const noop = () => {};

function advanceUntilIdleOrTimer(session) {
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 400) {
    if (session.effects.some((effect) => effect.type === 'timer')) return 'timer';
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else {
      session.tick();
      if (session.wait !== 'loader') session.didRender();
    }
  }
  return session.wait;
}

function makeShippedMap17GasHarness({ customMap17 = null } = {}) {
  const { ctx: c } = makeRoomHost(roomHost, modules, 206, 206);
  const mapsJson = customMap17
    ? {
      ...modules.originalContext.mapsJson,
      maps: modules.originalContext.mapsJson.maps.map((m) => (m.id === 17 ? customMap17 : m)),
    }
    : modules.originalContext.mapsJson;
  const session = new GameSession({ ...modules.originalContext, mapsJson });

  // Reach shipped Map 17's live 10-minute gas phase (F14 opcode 22(10)) honestly.
  session.loadMap(17);
  assert.equal(advanceUntilIdleOrTimer(session), null);
  session.drainEffects();
  for (const eventId of [5, 5]) {
    assert.equal(session.inspect(eventId), true);
    assert.equal(advanceUntilIdleOrTimer(session), null);
    session.drainEffects();
  }
  assert.equal(session.inspect(2), true);
  assert.equal(advanceUntilIdleOrTimer(session), 'timer');

  let now = 1000;
  let queuedFrame = null;
  const calls = [];
  const paints = [];
  const pending = [];
  const profileSaves = [];

  Object.assign(c, modules.actions, {
    GAME_PACK: session.gamePack,
    session,
    maps: session.mapsById,
    sprites: modules.sprites,
    imageDimensions: modules.originalContext.imageDimensions,
    lastSnap: session.snapshot(),
    request: 1,
    screen: 'game',
    appHidden: false,
    paused: false,
    halt: false,
    mg: null,
    secondary: null,
    terminalGo: null,
    nativeCursorOwner: null,
    pendingActions: [],
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null,
    pendingNativeQuitSave: null,
    pendingRoomTimerResume: null,
    quickSaveState: null,
    menuRepaintWanted: null,
    miniLoaderOwner: null,
    gameTickMs: 55,
    lastTick: 1000,
    lastPlaytimeTick: 1000,
    lastMenuTick: 0,
    lastQuickRetry: 0,
    playtimeMs: 0,
    menuTickCount: 0,
    MENU_CADENCE_MS: 50,
    lastGeometry: null,
    armedUseSlot: null,
    useCursorArmed: false,
    profile: createProfile(),
    localStorage: {},
    mergeProfile: (_prev, exported) => importProfile(exported),
    loadProfile: () => createProfile(),
    storeProfile: (_storage, savedProfile) => {
      profileSaves.push(structuredClone(savedProfile));
    },
    timerRun: { running: false, minutes: 0, endsAt: 0, remainingMs: 0 },
    timerExpired: false,
    Date: { now: () => now },
    performance: { now: () => now },
    requestAnimationFrame: (callback) => { queuedFrame = callback; },
    gate: { isCurrent: (token) => token === c.request },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    ensureGameOverOwner: () => null,
    hitTestHudBottom,
    nativeMenu: { isOpen: () => false, snapshot: () => ({ open: false }) },
    minimapController: { isOpen: () => false, getPlan: () => null },
    playEffectSound: noop,
    ensureTrack: noop,
    trackKeyFor: () => null,
    syncChrome: noop,
    notify: noop,
    focusCanvas: noop,
    paintSessionAcquisitionOverlay: async () => {},
    runAction: (_name, action) => action(c.request),
    takeOwnedAction: (action) => action,
    pauseWithBoundary: (error) => { throw error; },
    reportError: (error) => { throw error; },
  });

  vm.runInContext(extraHostSource, c);

  c.paintOwner = c.createPaintOwner();
  c.placedSprites = c.createPlacedSpriteTracker();
  const rec = makeRecordingRenderer(modules);
  c.renderer = rec.renderer;
  const timerRecord = modules.assets.singleImage(modules.manifest, 'i/_IMG_TN');

  // Drain F14's opcode 22(10) effect into the real host timer, then finish F14 dialogues 43/44.
  // Approved ROP1-B267: armed paused while the instruction dialogue owns the frame.
  c.processEffects(session.drainEffects(), c.request);
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.minutes, 10);
  assert.equal(advanceUntilIdleOrTimer(session), null);
  c.processEffects(session.drainEffects(), c.request);
  c.lastSnap = session.snapshot();
  assert.equal(c.isRoomIdle(c.lastSnap), true);
  // GameFrame_Process resumes the paused gas clock when the room owns the frame.
  c.resumeTimer();
  assert.equal(c.timerRun.running, true);

  const realRender = c.renderer.render.bind(c.renderer);
  c.renderer.render = async (scene) => {
    const confirmation = structuredClone(session.snapshot().nativeCursorInput?.confirmation ?? null);
    const result = await realRender(scene);
    paints.push({
      clock: now,
      frame: c.gameFrame,
      waitAfterMapPaint: session.wait,
      funcAfterMapPaint: session.snapshot().funcId,
      confirmationBeforePaint: confirmation,
      timerRemainingMs: scene.timer?.remainingMs ?? null,
      status: result.status,
    });
    return result;
  };

  const realInspect = session.inspect.bind(session);
  session.inspect = (eventId) => {
    const dispatched = realInspect(eventId);
    calls.push({ kind: 'inspect', eventId, dispatched, funcId: session.snapshot().funcId });
    return dispatched;
  };

  const realExpiry = session.fireTimerExpiry.bind(session);
  session.fireTimerExpiry = (opts) => {
    const digits = rec.ops.filter((op) => op.op === 'image' && op.url === timerRecord.src).length;
    const waitBefore = session.wait;
    const funcBefore = session.snapshot().funcId;
    const dispatched = realExpiry(opts);
    calls.push({
      kind: 'fireTimerExpiry',
      opts: opts ? { ...opts } : null,
      dispatched,
      digits,
      waitBefore,
      funcBefore,
      funcAfter: session.snapshot().funcId,
      bit110: getSwitchEvent(session.game, 110),
    });
    return dispatched;
  };

  const realRenderGame = c.renderGame;
  c.renderGame = (...args) => {
    const task = realRenderGame(...args);
    pending.push(task);
    return task;
  };

  c.requestAnimationFrame(c.frameLoop);
  const flush = async () => {
    while (pending.length) await Promise.all(pending.splice(0));
  };
  const frame = async (time) => {
    now = time;
    assert.equal(typeof queuedFrame, 'function', `expected queued RAF at ${time}`);
    const callback = queuedFrame;
    queuedFrame = null;
    callback(time);
    await flush();
  };
  const clear = () => {
    calls.length = 0;
    paints.length = 0;
    rec.ops.length = 0;
  };

  return { c, session, calls, paints, rec, profileSaves, frame, flush, clear };
}

test('Approved ROP1-B116 (S02-V01): confirming Map 17 event 6 on the gas-expiry Render runs F23 then delivers C11 (F25 -> GameOver 0)', async () => {
  const h = makeShippedMap17GasHarness();
  const { c, session } = h;
  const endsAt = c.timerRun.endsAt;
  assert.equal(endsAt, 601000);

  // Map 17 origin is (17, 97); world (65, 185) selects floor zone event 6 -> F23.
  // Schedule 1 touch-move paint + 4 c/_SPR_C_0 confirmation paints so the 4th
  // confirmation paint lands at endsAt (remainingMs === 0).
  const t0 = endsAt - 4 * 55;
  assert.equal(c.queueNativeWorldPoint({ x: 17 + 65, y: 97 + 185 }), true);

  await h.frame(t0); // consumes world point (65, 185) and queues OK for next Process
  assert.equal(session.snapshot().cursor.x, 65);
  assert.equal(session.snapshot().cursor.y, 185);
  assert.equal(session.wait, null);

  await h.frame(t0 + 55); // confirmation paint 1/4
  await h.frame(t0 + 110); // confirmation paint 2/4
  await h.frame(t0 + 165); // confirmation paint 3/4
  assert.equal(session.wait, null);
  assert.equal(c.timerRun.running, true);
  assert.equal(getSwitchEvent(session.game, 110), 0);

  h.clear();
  await h.frame(endsAt); // confirmation paint 4/4 coincides with gas deadline (remainingMs === 0)

  // Native order on that Render is preserved: Cursor_doingOkKey starts F23 and pauses
  // gas first, then GameFrame_drawTimer draws 8 zero digits, sets bit 110, disarms
  // both clocks, and holds event 11 pending while F23 runs.
  assert.equal(h.paints.length, 1);
  assert.equal(h.paints[0].timerRemainingMs, 0);
  assert.equal(h.calls.length, 2);
  assert.deepEqual(h.calls[0], { kind: 'inspect', eventId: 6, dispatched: true, funcId: 23 });
  assert.deepEqual(h.calls[1], {
    kind: 'fireTimerExpiry',
    opts: { nativeFrameTail: true },
    dispatched: false,
    digits: 8,
    waitBefore: 'camera',
    funcBefore: 23,
    funcAfter: 23,
    bit110: 1,
  });
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.minutes, 0);
  assert.deepEqual(session.game.timer, { minutes: 0, running: false });

  // Drive F23 (op2 cursor glide to (65,192) -> op37 text 56) through real frameLoop ticks.
  let t = endsAt;
  let guard = 0;
  while (session.wait !== 'dialogue' && guard++ < 20) {
    t += 55;
    await h.frame(t);
  }
  assert.equal(session.wait, 'dialogue');
  assert.equal(session.snapshot().funcId, 23);
  assert.equal(session.dialogue?.textId, 56);

  // Advance through F23 and held C11 (F25) via the real host advanceInput() + frameLoop;
  // the room must never return to untimed idle, and F25 must unlock Ending 0 and reach GameOver 0.
  let sawUntimedIdle = false;
  let enteredF25 = false;
  guard = 0;
  while (session.wait !== 'gameover' && guard++ < 200) {
    if ((session.wait === 'dialogue' || session.wait === 'delay') && !session.hasPendingNativeWaitAck()) {
      c.advanceInput();
    }
    t += 55;
    await h.frame(t);
    const snap = session.snapshot();
    if (snap.funcId === 25) enteredF25 = true;
    if (snap.wait === null && snap.funcId === null) {
      sawUntimedIdle = true;
      break;
    }
  }

  assert.equal(sawUntimedIdle, false, 'expired gas room must never return to untimed idle');
  assert.equal(enteredF25, true, 'held timeout event 11 (F25) must run as soon as F23 ends');
  assert.equal(Boolean(session.pendingTimerExpiry), false);
  assert.equal(session.wait, 'gameover');
  assert.deepEqual(session.pendingRequest, { type: 'gameover', id: 0 });
  assert.equal(getSwitchEnd(session.profile, 0), 1, 'F25 opcode 54(0) unlocks Time Over ending 0');
  assert.equal(h.profileSaves.length, 1, 'processEffects persists Ending 0 profileSave immediately');
});

test('Approved ROP1-B116 (S02-V01) control: without simultaneous confirmation, the same Map 17 deadline Render dispatches F25 immediately', async () => {
  const h = makeShippedMap17GasHarness();
  const { c, session } = h;
  const endsAt = c.timerRun.endsAt;

  await h.frame(endsAt - 55);
  assert.equal(session.wait, null);
  assert.equal(getSwitchEvent(session.game, 110), 0);

  h.clear();
  await h.frame(endsAt);

  assert.equal(h.paints.length, 1);
  assert.equal(h.paints[0].timerRemainingMs, 0);
  assert.equal(h.calls.length, 1);
  assert.deepEqual(h.calls[0], {
    kind: 'fireTimerExpiry',
    opts: { nativeFrameTail: true },
    dispatched: true,
    digits: 8,
    waitBefore: null,
    funcBefore: null,
    funcAfter: 25,
    bit110: 1,
  });
  assert.equal(Boolean(session.pendingTimerExpiry), false);
  assert.equal(session.wait, 'fade');
  assert.equal(session.snapshot().funcId, 25);
  assert.equal(c.timerRun.running, false);
});

test('Approved ROP1-B116 (S02-V01) guards: skip, opcode 22 rearm/disarm, opcode 19 minigame handoff, serialize, and non-pack1', async () => {
  // 1. Skipping (#) the blocking inspection after serialize/deserialize still delivers C11 without skipping C11 itself.
  {
    const h = makeShippedMap17GasHarness();
    const { c, session } = h;
    const endsAt = c.timerRun.endsAt;
    const t0 = endsAt - 4 * 55;
    c.queueNativeWorldPoint({ x: 17 + 65, y: 97 + 185 });
    await h.frame(t0);
    await h.frame(t0 + 55);
    await h.frame(t0 + 110);
    await h.frame(t0 + 165);
    await h.frame(endsAt);
    assert.equal(session.snapshot().funcId, 23);

    // Roundtrip serialize/deserialize while the held expiry is pending mid-event.
    const saved = session.serialize();
    const restored = GameSession.deserialize(saved, modules.originalContext);
    restored.setSkipEvent(true);
    restored.tick();
    assert.equal(restored.snapshot().funcId, 25, 'skipping F23 delivers held timeout event 11 (F25)');
    assert.equal(restored.skipping, false, 'skip clears at F23 end before F25 begins');
    assert.equal(restored.wait, 'fade');
    assert.equal(Boolean(restored.pendingTimerExpiry), false);
  }

  // 2. If the blocking script explicitly disarms/rearms the timer via opcode 22 (e.g. Map 21 F7 op22(0)),
  //    pendingTimerExpiry is cleared and C11 does not fire.
  {
    const orig17 = modules.originalContext.mapsJson.maps.find((m) => m.id === 17);
    const customMap17 = {
      ...orig17,
      functions: {
        ...orig17.functions,
        // Append op22(0) ('1600') after F23's existing bytecode ('024100c00025ff38').
        chunks: orig17.functions.chunks.map((fc) => (fc.id === 23 ? { ...fc, hex: `${fc.hex}1600` } : fc)),
      },
    };
    const h = makeShippedMap17GasHarness({ customMap17 });
    const { c, session } = h;
    const endsAt = c.timerRun.endsAt;
    const t0 = endsAt - 4 * 55;
    c.queueNativeWorldPoint({ x: 17 + 65, y: 97 + 185 });
    await h.frame(t0);
    await h.frame(t0 + 55);
    await h.frame(t0 + 110);
    await h.frame(t0 + 165);
    await h.frame(endsAt);
    assert.equal(session.pendingTimerExpiry, true);

    let t = endsAt;
    while (session.wait !== 'dialogue') {
      t += 55;
      await h.frame(t);
    }
    session.advanceDialogue(); // executes trailing op22(0) and finishes F23
    assert.equal(Boolean(session.pendingTimerExpiry), false);
    assert.equal(session.wait, null);
    assert.equal(session.snapshot().funcId, null);
  }

  // 3. If a minigame-entry event (opcode 19, e.g. Map 17 F7) starts on the gas-expiry Render,
  //    held C11 runs at the opcode-19 event boundary instead of opening an untimed minigame.
  {
    const orig17 = modules.originalContext.mapsJson.maps.find((m) => m.id === 17);
    const f7 = orig17.functions.chunks.find((fc) => fc.id === 7);
    const customMap17 = {
      ...orig17,
      functions: {
        ...orig17.functions,
        chunks: orig17.functions.chunks.map((fc) => (fc.id === 23 ? { ...fc, hex: f7.hex } : fc)),
      },
    };
    const h = makeShippedMap17GasHarness({ customMap17 });
    const { c, session } = h;
    const endsAt = c.timerRun.endsAt;
    const t0 = endsAt - 4 * 55;
    c.queueNativeWorldPoint({ x: 17 + 65, y: 97 + 185 });
    await h.frame(t0);
    await h.frame(t0 + 55);
    await h.frame(t0 + 110);
    await h.frame(t0 + 165);
    await h.frame(endsAt);
    assert.equal(session.wait, 'dialogue');

    session.advanceDialogue(); // reaches op19(0) yieldTo
    assert.equal(session.wait, 'yieldTo');
    session.tick(); // fireYieldAction(op 19) intercepts held expiry and dispatches F25
    assert.equal(session.snapshot().funcId, 25);
    assert.equal(session.wait, 'fade');
    assert.equal(session.pendingLoader, null);
    assert.equal(Boolean(session.pendingTimerExpiry), false);
  }

  // 4. Packs 2..6 reject fireTimerExpiry({ nativeFrameTail: true }) while busy.
  for (const packId of [2, 3, 4, 5, 6]) {
    const s = new GameSession({
      mapsJson: { maps: [] },
      spritesJson: { sprites: [] },
      gamePack: { id: packId },
    });
    s.game.timer = { minutes: 1, running: true };
    s.wait = 'dialogue';
    assert.throws(() => s.fireTimerExpiry({ nativeFrameTail: true }), /event busy/);
    assert.equal(Boolean(s.pendingTimerExpiry), false);
  }
});
