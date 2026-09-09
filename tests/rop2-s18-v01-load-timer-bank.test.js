/** Pack-2 S18 round 3 — restoring a timed save reproduces GameFrame_loadTimer's
 *  TimerOn -> GM_LoadImage -> TimerPause(1) interval.
 *
 *  Native ground truth (libroomofprey2.arm32; located through .analysis/rop2
 *  like the other committed pack-2 tests):
 *   - GameData_LoadGame @0x42298 decodes the saved remaining ms and calls
 *     GameFrame_loadTimer @0x425f8. LoadFrame_Process runs TimerInit before
 *     this full load (@0x5b77c/@0x5b798) and GameFrame_loadRes after it
 *     (@0x5b7d4), which never rebases the timer again.
 *   - GameFrame_loadTimer @0x431cc: positive remaining -> GameFrame_TimerOn
 *     @0x431d8; then mov r0,#1 + b GameFrame_TimerPause @0x431dc/0x431e4.
 *   - GameFrame_TimerOn @0x43174 stores the saved limit @0x43184, samples
 *     MIDASKernelManager::currentTime @0x4318c (start anchor @0x43198),
 *     clears accum @0x4319c and TAIL-CALLS GM_LoadImage (i/IMG_TIMER)
 *     @0x431c0 — the load runs INSIDE the running timer.
 *   - GameFrame_TimerPause(1) @0x430c0 samples AGAIN @0x43104 and banks
 *     `now - anchor` into +0x20 @0x43108-0x4311c. The paused restored clock
 *     therefore already misses the timer-image install interval.
 *
 *  The production host (src/app.js applyRoP2RunLanding + importRoP2RunRecord,
 *  and RoP2GameSession.importCheckpoint) must bank that interval.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';
import { createRoP2SavesAdapter, importRoP2RunRecord, projectRoP2RunRecord } from '../src/ui/rop2/host/saves.js';
import { createRoP2KeyLatch } from '../src/ui/rop2/keylatch.js';
import { rop2SkyIgnoresHash } from '../src/game/rop2/sky.js';
import { isRoP2IdleRoomOwner } from '../src/render/rop2/room.js';
import { APP_SRC, buildHostHarness, extractFunction } from './helpers/rop2-host-test-harness.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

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

const BIN = fs.readFileSync(locatePack2Elf(ROOT));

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
  throw new Error(`VA 0x${va.toString(16)} not in any PT_LOAD segment`);
}
const u32 = (va) => BIN.readUInt32LE(vaOff(BIN, va));
const hx = (n) => `0x${n.toString(16).padStart(8, '0')}`;

function freshSession(maps = []) {
  return new RoP2GameSession({
    maps, sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
}

/** Run the production applyRoP2RunLanding with the host seams stubbed. */
async function landRun(decoded, { full = true, loadMs = 5 } = {}) {
  const session = freshSession();
  let clock = 1000;
  let imageLoads = 0;
  const status = [];
  const scope = {
    Date: { now: () => clock },
    Math, Number, JSON, String, Promise,
    canvas: { dataset: {} },
    begin: null,
    INSPECT: false,
    mountRoP2InspectHarness: () => {},
    beginRoP2Opening: async () => {},
    gate: { isCurrent: () => true },
    token: 1,
    reportError: () => {},
    rop2PrevWait: null,
    rop2SoftkeyStarted: false,
    installRoP2DefaultFrameRate: () => {},
    ensureRoP2TimerArt: async () => { imageLoads += 1; clock += loadMs; return {}; },
    importRoP2RunRecord,
    rop2RepaintAfterTap: async () => session.snapshot(),
    rop2ResetWorldNav: () => {},
    rop2PublishWaitState: () => {},
    rop2Status: (text) => { status.push(text); },
    runDigest: () => ({ mapId: session.mapId }),
    rop2: {
      session,
      enterScene: (mapId) => { session.mapId = mapId; },
      repaintAfterTap: async () => session.snapshot(),
    },
  };
  const body = `${extractFunction(APP_SRC, 'applyRoP2RunLanding')}\nreturn applyRoP2RunLanding;`;
  const fn = new Function('scope', `with (scope) {\n${body}\n}`);
  await fn(scope)(decoded, { full });
  assert.equal(scope.canvas.dataset.rop2SaveError, undefined, 'landing completed without rop2SaveError');
  return { session, status, imageLoads, clock };
}

test('S18-V01 native words: LoadGame -> loadTimer -> TimerOn/GM_LoadImage/TimerPause', () => {
  assert.equal(hx(u32(0x425f8)), '0xeb0002f3', 'bl GameFrame_loadTimer @0x425f8 in GameData_LoadGame');
  assert.equal(hx(u32(0x431d8)), '0xebffffe5', 'bl GameFrame_TimerOn @0x431d8 (positive remaining)');
  assert.equal(hx(u32(0x431dc)), '0xe3a00001', 'mov r0,#1 @0x431dc');
  assert.equal(hx(u32(0x431e4)), '0xeaffffb5', 'b GameFrame_TimerPause @0x431e4');
  assert.equal(hx(u32(0x4318c)), '0xeb00da76', 'TimerOn bl MIDASKernelManager::currentTime @0x4318c');
  assert.equal(hx(u32(0x431c0)), '0xea0023f1', 'TimerOn b GM_LoadImage (i/IMG_TIMER) @0x431c0');
  assert.equal(hx(u32(0x43104)), '0xeb00da98', 'TimerPause(1) bl currentTime @0x43104');
  assert.equal(hx(u32(0x43108)), '0xe1c421d8', 'ldrd r2,r3,[r4,#0x18] @0x43108 (anchor)');
  assert.equal(hx(u32(0x4311c)), '0xe1c422f0', 'strd r2,r3,[r4,#0x20] @0x4311c (accum bank)');
});

test('S18-V01 full load: the timer-image install interval is consumed before the restored clock pauses', async () => {
  const decoded = {
    run: { mapId: 24, timerRemainingMs: 599948, timerTickTime: -1, timerTickEvtNum: -1 },
  };
  const five = await landRun(decoded, { loadMs: 5 });
  assert.equal(five.imageLoads, 1, 'a positive saved remaining runs the TimerOn image load');
  assert.deepEqual(
    {
      limitMs: five.session.game.timer2.limitMs,
      elapsedMs: five.session.game.timer2.elapsedMs,
      paused: five.session.game.timer2.paused,
      loaded: five.session.game.timer2.loaded,
      remainingMs: five.session.game.timer2.limitMs - five.session.game.timer2.elapsedMs,
    },
    { limitMs: 599948, elapsedMs: 5, paused: true, loaded: true, remainingMs: 599943 },
    'TimerOn(599948) -> 5 ms image load -> TimerPause(1): remaining 599943 (@0x43108-0x4311c)',
  );

  const one = await landRun(decoded, { loadMs: 1 });
  assert.equal(one.session.game.timer2.elapsedMs, 1, 'a 1 ms clock boundary restores 599947 ms');
  assert.equal(one.session.game.timer2.limitMs - one.session.game.timer2.elapsedMs, 599947);

  const negOne = await landRun(decoded, { loadMs: -1 });
  assert.equal(negOne.session.game.timer2.elapsedMs, -1, 'negative load delta banks -1 (GameFrame_TimerPause @0x43108-0x4311c)');
  assert.equal(negOne.session.game.timer2.limitMs - negOne.session.game.timer2.elapsedMs, 599949);

  const negFive = await landRun(decoded, { loadMs: -5 });
  assert.equal(negFive.session.game.timer2.elapsedMs, -5, 'negative load delta banks -5');
  assert.equal(negFive.session.game.timer2.limitMs - negFive.session.game.timer2.elapsedMs, 599953);

  const off = await landRun({ run: { mapId: 24, timerRemainingMs: 0 } }, { loadMs: 5 });
  assert.equal(off.imageLoads, 0, 'remaining <= 0 never reaches TimerOn (@0x431cc cmp/ble)');
  assert.equal(off.session.game.timer2.loaded, false);
  assert.equal(off.session.game.timer2.elapsedMs, 0);
});

test('S18-V01 checkpoint: the saved TimerOn->TimerPause bank is carried through importCheckpoint', async () => {
  const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
  const scenario = loadRoP2Scenario(mapsJson);
  const maps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  const imgDims = new Map(Array.from({ length: 160 }, (_, i) => [i, { w: 275, h: 206 }]));
  const make = () => new RoP2GameSession({
    maps, sprites: [], imageDimensions: imgDims, gamePack: ROP2_PACK, clearCount: 0,
  });
  const source = make();
  source.loadMap(24);
  let guard = 0;
  while ((source.wait !== null || source.funcQueue.length > 0) && guard++ < 600) {
    if (source.wait === 'dialogue') { source.advanceDialogue(); continue; }
    if (source.wait === 'popup') { source.dismissPopup(); continue; }
    if (source.wait === 'select') { source.respondSelect(0); continue; }
    source.tick(50);
  }
  assert.equal(source.wait, null, 'the shipped SCR_M_24 entry settles at room idle');
  source.game.timer2.limitMs = 600000;
  source.game.timer2.elapsedMs = 52;
  source.game.timer2.paused = false;
  source.game.timer2.loaded = true;
  const cp = source.exportCheckpoint();
  assert.equal(cp.rop2.timer.remainingMs, 599948);

  const target = make();
  target.importCheckpoint(cp, { timerLoadMs: 5 });
  assert.equal(target.game.timer2.limitMs, 599948);
  assert.equal(target.game.timer2.elapsedMs, 5, 'the restore banks the load interval (no elapsed 0)');
  assert.equal(target.game.timer2.paused, true);
  assert.equal(target.game.timer2.limitMs - target.game.timer2.elapsedMs, 599943);

  const negTarget = make();
  negTarget.importCheckpoint(cp, { timerLoadMs: -5 });
  assert.equal(negTarget.game.timer2.limitMs, 599948);
  assert.equal(negTarget.game.timer2.elapsedMs, -5, 'the restore carries a negative load delta (rollback)');
  assert.equal(negTarget.game.timer2.paused, true);
  assert.equal(negTarget.game.timer2.limitMs - negTarget.game.timer2.elapsedMs, 599953);
});

test('S18-V01 cold continue: frames are held while timer image load is in flight', async () => {
  const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
  const scenario = loadRoP2Scenario(mapsJson);
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const fresh = () => new RoP2GameSession({
    maps, sprites: [], imageDimensions: new Map(Array.from({ length: 160 }, (_, i) => [i, { w: 275, h: 206 }])),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  let session = fresh();
  session.loadMap(24);
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 600) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  assert.equal(session.wait, null);
  assert.ok(session.game.timer2.limitMs > 0);

  const storage = new Map();
  const canvas = { dataset: {}, width: 240, height: 400 };
  let now = 1000;
  let resolveImage;
  let landingPromise;
  let imagePending = false;
  const rop2 = { session, frameSampleAt: 0, advanceRoomTick: () => false, enterScene: (mapId) => session.loadMap(mapId) };
  const host = {
    title: { unmount() {}, mount() {}, tick() {} },
    audio: { handle() {}, noteGesture() {} },
    acquisition: { tick() {}, paint() {} },
    select: { tick() {}, paint() {} },
    gameover: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    credits: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
  };
  const scope = {
    Math, Number, JSON, String, Promise,
    Date: { now: () => now },
    canvas, rop2, rop2Host: host,
    rop2StartInFlight: false, rop2GameStarted: false, rop2SoftkeyStarted: false, rop2PrevWait: null,
    rop2Menu: { resetAnim() {}, isOpen: () => false },
    rop2Fx: null, rop2MenuLastResolvedCell: null, rop2Status() {},
    ensureRoP2TimerArt: () => {
      imagePending = true;
      return new Promise((resolve) => { resolveImage = () => { imagePending = false; resolve({}); }; });
    },
    importRoP2RunRecord,
    rop2RepaintAfterTap: async () => session.snapshot(),
    rop2ResetWorldNav() {},
    rop2PublishWaitState() {},
    installRoP2DefaultFrameRate() {},
    runDigest: () => ({ mapId: session.mapId }),
    begin: null, INSPECT: false,
    mountRoP2InspectHarness() {},
    gate: { isCurrent: () => true },
    token: 1, reportError() {},
    beginRoP2Opening: async () => {},
    rop2Mini: null, rop2OptOverlay: false, rop2Qm: { open: false }, rop2TimerArt: null, rop2WorldNav: null,
    rop2FrameBusy: false, rop2FrameDue: 0, rop2FrameLastSample: 1000,
    rop2RepaintChain: Promise.resolve(), rop2MenuTailPending: Promise.resolve(),
    renderer: { present() {} },
    getRoP2FrameSliceMs: () => 50,
    isRoP2IdleRoomOwner,
    paintRoP2WorldSavePopupHud() {},
    paintRoP2QuickMenuPanel() {},
  };
  const methods = new Function('scope', `with(scope) {
    ${extractFunction(APP_SRC, 'rop2ReleaseRunInterpreter')}
    ${extractFunction(APP_SRC, 'applyRoP2RunLanding')}
    ${extractFunction(APP_SRC, 'startRoP2Run')}
    ${extractFunction(APP_SRC, 'rop2FrameOwnerOnce')}
    ${extractFunction(APP_SRC, 'rop2PaintFrame')}
    ${extractFunction(APP_SRC, 'paintRoP2Overlays')}
    ${extractFunction(APP_SRC, 'paintRoP2RoomTimerHud')}
    return { startRoP2Run, applyRoP2RunLanding, rop2FrameOwnerOnce };
  }`)(scope);
  host.saves = createRoP2SavesAdapter({
    storage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) },
    canvas,
    session: {
      saveGameState: () => session.game,
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveItemState: () => ({ itemSlots: session.game.itemSlots ?? [], collSwitch: session.game.collSwitch ?? 0 }),
      saveProfileState: () => session.exportProfile(),
      installRunSave: (decoded, options) => {
        landingPromise = methods.applyRoP2RunLanding(decoded, options);
        return landingPromise;
      },
    },
  });
  assert.equal(host.saves.saveRun(), true, 'shipped timer saved');
  session = fresh();
  rop2.session = session;
  rop2.isScenePaintPending = () => session.mapId !== null;
  const saved = host.saves.loadRun({ full: true, handoff: false }).run;
  const originalNow = Date.now;
  try {
    Date.now = () => now;
    await methods.startRoP2Run('continue');
    assert.ok(imagePending);
    assert.equal(scope.rop2GameStarted, true);
    const h = buildHostHarness()(
      rop2, canvas, createRoP2KeyLatch(), host, { eventZones: {} },
      { isOpen: () => false }, { open: false }, 0, rop2SkyIgnoresHash, { isCurrent: () => true }, 1,
    );
    scope.rop2GameSlice = h.rop2GameSlice;
    const admitted = [];
    for (const at of [1050, 1100, 1150]) {
      now = at;
      admitted.push(await methods.rop2FrameOwnerOnce(at));
    }
    assert.deepEqual(admitted, [false, false, false], 'frames are not admitted while landing in flight');
    assert.equal(session.game.playTimeMs, saved.playTimeMs, 'playtime is preserved while pending');
    resolveImage();
    await landingPromise;
    assert.equal(canvas.dataset.rop2SaveError, undefined, 'landing succeeds without rop2SaveError');
    assert.equal(session.game.playTimeMs, saved.playTimeMs, 'final restored playtime matches saved playtime');

    // P2L6e-REV-02: GameData_LoadGame completes synchronously at
    // LoadFrame_Process @0x5b798; only afterwards does @0x5b7a0 call
    // GameFrame_PlaytimeStart. That function samples currentTime at
    // @0x43014 and stores the new playtime anchor at @0x43018.
    // Clocks are re-anchored when landing finishes (now = 1150).
    assert.equal(scope.rop2FrameLastSample, 1150, 'landing re-anchors rop2FrameLastSample');
    assert.equal(rop2.lastClockSampleAt, 1150, 'landing re-anchors lastClockSampleAt');
    rop2.isScenePaintPending = () => false;
    now = 1200;
    const firstAdmitted = await methods.rop2FrameOwnerOnce(now);
    assert.equal(firstAdmitted, true, 'first frame admitted at 1200');
    assert.equal(session.game.playTimeMs, saved.playTimeMs + 50,
      'first admitted frame charges 50 ms (1200 - 1150 anchor), not 200 ms');

    now = 1250;
    const secondAdmitted = await methods.rop2FrameOwnerOnce(now);
    assert.equal(secondAdmitted, true, 'second frame admitted at 1250');
    assert.equal(session.game.playTimeMs, saved.playTimeMs + 100, 'second frame advances another 50 ms');
  } finally {
    Date.now = originalNow;
  }
});
