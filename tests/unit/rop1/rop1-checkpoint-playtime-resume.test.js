// Consolidated unit suite (1 source file): tests/unit/rop1/rop1-checkpoint-playtime-resume.test.js
import { isRoomIdle } from '../../../src/packs/rop1/application/player-actions.js';
import { ROP1_PACK } from '../../../src/game/registry.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { fingerprintOf, saveGame, slotKey } from '../../../src/packs/rop1/application/saves.js';
import { createNativeTitleMenu } from '../../../src/packs/rop1/presentation/ui/native-title-menu.js';
import { createRop1HostContext, settle } from '../../helpers/rop1-host-test-harness.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// Actual modular title callback/Process/load/swap seam with the established
// real-save/VM fixture. Storage and paint completion are controlled IO, not
// native pixels.
// Approved ROP1-B124 (S15-V01): LoadFrame_Process @0x4d79c calls PlaytimeStart
// @0x3da74; port unpauses playtime at load so warm Continue counts the C0 opening
// interval like cold Continue, while keeping gameover-nextcycle (ROP1-B63) paused.
// GameFrame_Process @0x3dd78..0x3dddc runs after the C0 EventMgr Render.

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const fingerprint = fingerprintOf(manifest);
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name?.startsWith('mt/_IMG_M_')) continue;
  const image = manifest.images.find((item) => item.id === record.imageIds[0]);
  if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
}
const profile = { version: 1, options: [0, 1, 1, 4, 1], endings: [2, 128, 192] };
const characterData = { profileOfRow: () => 1, profileName: () => 'fixture profile' };
const deps = { mapsJson, spritesJson, imageDimensions, profile, characterData };

function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`fixture halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('fixture: step budget exceeded');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else if (snap.wait === 'select' || snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`fixture: unexpected ${snap.wait}`);
    } else session.tick();
  }
}

async function makeFixture(pack = 1, mapId = 0) {
  const original = new GameSession({
    ...deps,
    gamePack: { id: pack, opcodes: ROP1_PACK.opcodes },
  });
  original.startNewGame();
  driveIdle(original);
  if (mapId !== 0) {
    original.enterMap(mapId);
    driveIdle(original);
    assert.equal(original.snapshot().mapId, mapId);
  }
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
  saveGame(storage, 'manual:0', original, {
    fingerprint, timerRemainingMs: 123456, playtimeMs: 7890, mapTitle: 'fixture title',
  });
  const rawBefore = [...data.entries()];

  let now = 100000;
  const paints = [];
  const events = [];
  const errors = [];
  let busy = false;
  let request = 7;
  const gate = {
    issue: () => { events.push('generation'); request += 1; return request; },
    isCurrent: (token) => token === request,
  };
  const audioOwner = {
    snapshot: () => ({ bgmKey: null, ok: true, pending: false }),
    pauseBgm: () => 'paused',
    resumeAudio: () => true,
    stopBgm: () => {},
    resetSession: () => {},
    markRoomTransition: () => {},
    serviceNativeBgm: () => {},
    suspendNativeBgmPrepare: () => {},
    finishBgmRender: () => false,
    nativeBgmPrepareSuspended: () => false,
    setVolume: () => {},
    playSfx: () => 'pending',
  };
  const noop = () => {};
  const c = createRop1HostContext({
    GAME_PACK: { id: pack }, screen: 'title', request, gate, storage,
    mapsJsonRaw: mapsJson, spritesJsonRaw: spritesJson, imageDimensions, fingerprint,
    profile, characterData,
    lastSnap: original.snapshot(), lastMapId: 0, lastTick: 100000, gameTickMs: 55,
    playtimeMs: 4500, lastPlaytimeTick: 42, retainedNativePlaytimePaused: false,
    pendingCheckpointPlaytimeResume: null, pendingAppTimerResume: null,
    timerRun: { running: true, endsAt: 1230000, remainingMs: 654321, minutes: 10 },
    Date: { now: () => now }, performance: { now: () => now },
    gameTouchClock: () => now, requestAnimationFrame: noop,
    notify: (message) => errors.push(String(message)),
    reportError: (error) => errors.push(error),
    pauseWithBoundary: (error) => { throw error; },
    ensureTrack: noop,
    desiredTrackKey: () => null,
    getAudioOwner: () => audioOwner,
    quickSaveOwnsInput: () => false,
    isRoomIdle,
    renderer: { invalidate: noop, present: noop },
    syncChrome: noop,
    buildInspector: noop,
    refreshTitleMount: noop,
    requestTitlePaint: noop,
    paintTitleMenuOverlay: async () => { paints.push({ owner: 'title', frame: c.gameFrame }); },
    drawTitle: async () => { paints.push({ owner: 'title', frame: c.gameFrame }); },
    processNativeTitleReturn: () => false,
    frameErrorOwnsGameplay: () => false,
    syncTitleDestinationMusic: noop,
    tickTimer: noop,
    syncPlacedBank: noop,
    mapTitleText: () => null,
    tickDialogueReveal: () => false,
    buildTitleMenu: noop,
    enterGame: noop,
    createTerminalReceipt: (value) => value,
    pushTerminalReceipt: () => {},
    minigameTimerStrip: () => null,
  });
  // The title lane reads the page-lifetime storage seam directly.
  Object.defineProperty(c, 'localStorage', {
    configurable: true, enumerable: true, writable: true, value: storage,
  });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      const desc = Object.getOwnPropertyDescriptor(c, 'localStorage');
      if (!desc) return null;
      return desc.get ? desc.get.call(c) : desc.value;
    },
    set(value) {
      Object.defineProperty(c, 'localStorage', {
        configurable: true, enumerable: true, writable: true, value,
      });
    },
  });
  c.session = original;
  c.lastSnap = original.snapshot();
  // Drive the visibility boundary directly instead of through the browser
  // frame-delivery mirror (the fixture has no in-flight guest callback).
  for (const holder of [c.runtime, c.ports]) {
    if (holder && Object.prototype.hasOwnProperty.call(holder, 'pack1FrameDelivery')) delete holder.pack1FrameDelivery;
  }
  c.pack1FrameDelivery = null;
  c.mgTimerStripTask = null;
  c.runtime.paintOwner = {
    busy: () => busy,
    begin: () => { busy = true; return true; },
    isOwner: (token) => busy && token === c.request,
    finish: () => { busy = false; },
    reset: () => { busy = false; },
    markOwnerDirty: noop,
  };
  c.api.paintOwner = c.runtime.paintOwner;
  c.runtime.portraits = { reset: noop };
  c.runtime.placedSprites = { reset: noop };
  c.api.minimapController.forceClose = noop;

  c.renderGame = async (token) => {
    const snap = c.session.snapshot();
    paints.push({ owner: 'game', token, frame: c.gameFrame, map: snap.mapId,
      wait: snap.wait, alpha: snap.alpha, fade: snap.fade && { ...snap.fade }, playtimeMs: c.playtimeMs });
  };
  const actualEffects = c.processEffects;
  c.processEffects = (fx, token) => actualEffects(fx, token);
  c.closeTitleMenuSilent = () => { c.titleMenu = null; };

  const menu = createNativeTitleMenu({
    hasCheckpoint: true, checkpointPreview: { mapTitle: 'fixture title', playtime: '', route: 0 },
    endings: [], createdAt: 99000, now: () => now, getProcessFrame: () => c.gameFrame,
  });
  menu.skipTitleGate(); menu.pressKey('ok'); menu.pressKey('ok'); menu.pressKey('ok');
  assert.equal(menu.state.view, 'confirm');
  c.titleMenu = menu;
  c.titleCheckpoint = { slot: 'manual:0', raw: storage.getItem(slotKey('manual:0')) };
  return { c, original, rawBefore, menu, paints, events, errors,
    set: (value) => { now = value; },
    async frame(value) {
      now = value; c.frameLoop(value); await settle();
      assert.deepEqual(errors, []);
    },
    storage: () => [...rawBefore].map(([key]) => [key, c.localStorage.getItem(key)]),
  };
}

const SAVED = 7890, RESTORE = 100050, PERIOD = 55;

async function loadedFixture(inheritedPaused = true) {
  const f = await makeFixture(1, 19), c = f.c;
  // Warm QuitMenu->title retained the native pause bit; a cold process did
  // not. This is explicit fixture state, not a guess from session existence.
  c.retainedNativePlaytimePaused = inheritedPaused;
  c.pendingCheckpointPlaytimeResume = null;
  c.pendingAppTimerResume = null;
  // Unrelated title-return owner stays absent. Use actual timer resume, so a
  // proposed playtime fix cannot accidentally release the gas clock during C0.
  c.nativeTitleReturnOwnsInput = () => false;
  const recordPaint = c.renderGame;
  c.renderGame = async (...args) => {
    const paintedSession = c.session;
    await recordPaint(...args);
    // The existing fixture records the paint. This explicit completion drives
    // the real VM's title counter, just as a successful production paint does.
    if (c.session === paintedSession && c.gate.isCurrent(args[0])) paintedSession.didRender();
  };
  await c.titleContinueFlow();
  await f.frame(RESTORE);
  assert.notEqual(c.session, f.original);
  assert.equal(c.session.snapshot().mapId, 19);
  assert.equal(c.session.snapshot().wait, 'fade');
  assert.equal(c.playtimeMs, SAVED);
  assert.equal(c.lastPlaytimeTick, RESTORE);
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.remainingMs, 123456);
  assert.deepEqual(f.storage(), f.rawBefore, 'Continue does not rewrite the checkpoint');
  return f;
}

test('cold Continue keeps the restored gas timer armed for minigame HUD and expiry', async () => {
  const f = await loadedFixture(false), c = f.c;
  assert.equal(c.timerRun.running, false, 'C0 keeps the restored countdown paused');
  assert.equal(c.timerRun.remainingMs, 123456, 'do not round or reset saved milliseconds');
  assert.ok(c.timerRun.minutes > 0,
    'the actual minigame asset, HUD, and expiry owners use this armed marker');
  assert.deepEqual(f.storage(), f.rawBefore, 'arming the host timer must not rewrite the save');
});

for (const remaining of [0, 1, 60000, 60001]) test(`loading ${remaining}ms preserves the exact countdown and its armed state`, async () => {
  const f = await makeFixture(1, 19), c = f.c;
  saveGame(c.localStorage, 'manual:0', f.original, {
    fingerprint: c.fingerprint, timerRemainingMs: remaining, playtimeMs: SAVED,
  });
  const saved = c.localStorage.getItem(slotKey('manual:0'));
  c.loadFromSlot('manual:0', { deferLoader: true });
  assert.equal(c.timerRun.remainingMs, remaining);
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.endsAt, 0);
  assert.equal(c.timerRun.minutes > 0, remaining > 0,
    'positive sub-minute saves stay armed; a saved zero stays off');
  assert.equal(c.localStorage.getItem(slotKey('manual:0')), saved);
});

test('the Pack1 restored-timer repair does not change the other host branch', async () => {
  const f = await makeFixture(2, 19), c = f.c;
  c.loadFromSlot('manual:0', { deferLoader: true });
  assert.equal(c.timerRun.remainingMs, 123456);
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.endsAt, 0);
  assert.equal(c.timerRun.minutes, 0, 'leave non-Pack1 host metadata unchanged');
  assert.deepEqual(f.storage(), f.rawBefore);
});

test('Approved ROP1-B124 (S15-V01): warm Continue playtime accrues through real C0 fade/title like cold Continue', async () => {
  const f = await loadedFixture(), c = f.c, rows = [];
  let now = RESTORE;
  // Bounded fixture observation, not an input-plan repair or a native replay.
  // Finish the real C0 first, then assert every recorded clock observation so
  // fixture errors cannot be hidden by the first expected playtime failure.
  for (let n = 0; n < 100 && !isRoomIdle(c.session.snapshot()); n += 1) {
    const before = c.session.snapshot();
    now += PERIOD;
    await f.frame(now);
    rows.push({ now, beforeWait: before.wait, idle: isRoomIdle(c.session.snapshot()),
      playtime: c.playtimeMs, timerRunning: c.timerRun.running, paintCount: f.paints.length });
  }
  assert.ok(rows.some((r) => r.beforeWait === 'fade'), 'actual C0 fade was serviced');
  assert.ok(rows.some((r) => r.beforeWait === 'title'), 'actual C0 title was serviced');
  assert.ok(rows.at(-1)?.idle, 'C0 must retire within the bounded fixture');
  assert.equal(rows.at(-1).paintCount, rows.at(-2).paintCount,
    'owner-installing EventMgr Render holds the preceding framebuffer');
  for (const row of rows) {
    assert.equal(row.timerRunning, false, `gas must stay paused at ${row.now}`);
    assert.equal(row.playtime, SAVED + row.now - RESTORE, `warm C0 ${row.beforeWait} must accrue playtime at ${row.now} (ROP1-B124)`);
  }
});

test('Approved ROP1-B124 (S15-V01): first actual room Process preserves already-running playtime anchor on warm Continue', async () => {
  const f = await loadedFixture(), c = f.c;
  let now = RESTORE, steps = 0;
  while (!isRoomIdle(c.session.snapshot()) && steps++ < 100) {
    now += PERIOD;
    await f.frame(now);
  }
  assert.ok(isRoomIdle(c.session.snapshot()));
  const retiredAt = now;
  now += PERIOD;
  await f.frame(now);
  const firstRoom = { playtime: c.playtimeMs, anchor: c.lastPlaytimeTick,
    running: c.timerRun.running, remaining: c.timerRun.remainingMs, deadline: c.timerRun.endsAt };
  now += PERIOD;
  await f.frame(now);
  assert.equal(firstRoom.playtime, SAVED + (retiredAt + PERIOD - RESTORE), 'first GameFrame Process preserves already-running playtime anchor');
  assert.equal(firstRoom.anchor, retiredAt + PERIOD);
  assert.equal(firstRoom.running, true);
  assert.equal(firstRoom.remaining, 123456);
  assert.equal(firstRoom.deadline, retiredAt + PERIOD + 123456);
  assert.equal(c.retainedNativePlaytimePaused, false, 'real room Process preserves the unpaused playtime flag');
  assert.equal(c.playtimeMs, SAVED + (retiredAt + 2 * PERIOD - RESTORE), 'next Process accrues continuous running playtime');
  assert.deepEqual(f.storage(), f.rawBefore);
});

test('cold unpaused Continue accrues throughout real C0 while the loaded gas timer stays paused', async () => {
  const f = await loadedFixture(false), c = f.c, rows = [];
  assert.equal(c.pendingCheckpointPlaytimeResume, null, 'cold paused0 cannot acquire a warm paused1 receipt');
  assert.equal(c.retainedNativePlaytimePaused, false);
  let now = RESTORE;
  for (let n = 0; n < 100 && !isRoomIdle(c.session.snapshot()); n += 1) {
    const before = c.session.snapshot();
    now += PERIOD;
    await f.frame(now);
    rows.push({ now, beforeWait: before.wait, idle: isRoomIdle(c.session.snapshot()),
      playtime: c.playtimeMs, timerRunning: c.timerRun.running, pauseBit: c.retainedNativePlaytimePaused });
  }
  assert.ok(rows.some((r) => r.beforeWait === 'fade'));
  assert.ok(rows.some((r) => r.beforeWait === 'title'));
  assert.ok(rows.at(-1)?.idle);
  for (const row of rows) {
    assert.equal(row.playtime, SAVED + row.now - RESTORE, `cold C0 elapsed time at ${row.now}`);
    assert.equal(row.pauseBit, false, 'C0 may not synthesize PlaytimePause(1)');
    assert.equal(row.timerRunning, false, 'playtime and gas are independent pause states');
  }
  const retiredAt = now;
  await f.frame(now += PERIOD);
  assert.equal(c.playtimeMs, SAVED + now - RESTORE, 'first room Process preserves the already-running playtime anchor');
  assert.equal(c.timerRun.running, true);
  assert.equal(c.timerRun.endsAt, retiredAt + PERIOD + 123456);
  await f.frame(now += PERIOD);
  assert.equal(c.playtimeMs, SAVED + now - RESTORE);
  assert.deepEqual(f.storage(), f.rawBefore, 'no save rewriting to repair elapsed time');
});

test('Approved ROP1-B124 (S15-V01): warm and cold Continue both clear inherited pause bit and create no pending checkpoint resume receipt', async () => {
  const warm = await loadedFixture(true), cold = await loadedFixture(false);
  assert.ok(warm.original && cold.original, 'the shared fixture intentionally supplies a prior session in both cases');
  assert.equal(warm.c.pendingCheckpointPlaytimeResume, null, 'Approved ROP1-B124: warm Continue unpauses at load');
  assert.equal(cold.c.pendingCheckpointPlaytimeResume, null, 'cold Continue unpauses at load');
  assert.equal(warm.c.retainedNativePlaytimePaused, false, 'Approved ROP1-B124: warm Continue clears pause byte');
  assert.equal(cold.c.retainedNativePlaytimePaused, false, 'cold Continue starts with pause byte 0');
});

test('actual Hide/Show during warm C0 pauses and resumes running playtime (ROP1-B124)', async () => {
  const f = await loadedFixture(true), c = f.c;
  assert.equal(c.pendingCheckpointPlaytimeResume, null);
  assert.equal(c.retainedNativePlaytimePaused, false);
  c.onAppHidden();
  assert.equal(c.retainedNativePlaytimePaused, true);
  c.onAppVisible();
  assert.equal(c.retainedNativePlaytimePaused, false);
  assert.equal(c.lastPlaytimeTick, RESTORE, 'Show establishes the new anchor');
  await f.frame(RESTORE + PERIOD);
  assert.equal(c.playtimeMs, SAVED + PERIOD, 'first visible RAF accrues from the Show anchor');
  await f.frame(RESTORE + 2 * PERIOD);
  assert.equal(c.session.snapshot().wait, 'fade', 'test remains inside actual C0, before room Process');
  assert.equal(c.playtimeMs, SAVED + 2 * PERIOD, 'ShowNotify resumes during C0');
  assert.equal(c.pendingCheckpointPlaytimeResume, null);
  assert.deepEqual(f.storage(), f.rawBefore);
});

for (const stale of ['session', 'request']) test(`checkpoint pause cannot freeze replacement ${stale} ownership`, async () => {
  const f = await loadedFixture(), c = f.c;
  const retiredSession = c.session;
  if (stale === 'session') {
    // Replace only the session to prove identity is checked independently of
    // the request token. The old fixture session is a genuine idle map19 VM.
    f.original.drainEffects(); // discard the fixture setup's already-serviced effects
    c.session = f.original;
    c.lastSnap = c.session.snapshot();
  } else {
    c.request = c.gate.issue();
  }
  c.playtimeMs = 9000;
  c.lastPlaytimeTick = RESTORE;
  await f.frame(RESTORE + PERIOD);
  assert.equal(c.playtimeMs, 9000 + PERIOD, 'stale receipt cannot suppress the replacement owner clock');
  assert.equal(c.lastPlaytimeTick, RESTORE + PERIOD);
  assert.equal(c.session, stale === 'session' ? f.original : retiredSession);
  assert.deepEqual(f.storage(), f.rawBefore);
});

test.after(() => {
  delete globalThis.localStorage;
});
