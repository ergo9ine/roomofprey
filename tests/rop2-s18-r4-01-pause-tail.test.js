/**
 * S18-R4-01: Running-to-paused room, interaction, save and minigame chapter
 * transitions drop the unsampled clock tail.
 *
 * Native references:
 * - GameFrame_TimerPause @0x430c0 (GameFrame.c):
 *   0x43100 loads saved elapsed, 0x43104 calls MC_knlCurrentTime,
 *   0x4310c..0x4311c banks elapsed + now - runningAnchor.
 * - GameFrame_PlaytimePause @0x42f98:
 *   0x42fd4 samples MC_knlCurrentTime, 0x42fe8..0x42ff8 banks _lPlayTime + now - anchor.
 * - GameFrame_KeyProc @0x44d3c:
 *   CLR/7/9 calls TimerPause(1) @0x44ec8, PlaytimePause(1) @0x44ed0;
 *   0 key (quick save) calls TimerPause(1) @0x44f6c, PlaytimePause(1) @0x44f74.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

import { parse } from 'acorn';

import { ROP2_PACK } from '../src/game/registry.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';
import { KEY } from '../src/game/rop2/minigames/index.js';
import { encodeRunSave, decodeRunSave, applyLoad } from '../src/game/rop2/saves.js';
import { projectRoP2RunRecord, createRoP2SavesAdapter, importRoP2RunRecord } from '../src/ui/rop2/host/saves.js';
import { extractFunction, APP_SRC } from './helpers/rop2-host-test-harness.js';
import { makeHost, flush } from './helpers/rop2-s13-r2-host.js';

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

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    const type = buf.readUInt32LE(off);
    if (type !== 1) continue;
    const pVaddr = buf.readUInt32LE(off + 0x08);
    const pMemsz = buf.readUInt32LE(off + 0x14);
    const pOffset = buf.readUInt32LE(off + 0x04);
    if (va >= pVaddr && va < pVaddr + pMemsz) {
      return pOffset + (va - pVaddr);
    }
  }
  return null;
}

test('S18-R4-01 native words: GameFrame_TimerPause @0x430c0 and PlaytimePause @0x42f98 sample now - anchor', () => {
  const elfPath = locatePack2Elf(ROOT);
  if (!fs.existsSync(elfPath)) return;
  const buf = fs.readFileSync(elfPath);

  // GameFrame_TimerPause @0x430c0:
  // 0x43100: ldrd r6, r7, [r4, #0x20] (load elapsed)
  // 0x43104: bl MC_knlCurrentTime @0x79b6c
  // 0x43108: ldrd r2, r3, [r4, #0x18] (load anchor)
  // 0x4310c: subs r2, r6, r2
  // 0x43114: adds r2, r2, r0
  // 0x4311c: strd r2, r3, [r4, #0x20] (store elapsed)
  const tpOff = vaOff(buf, 0x43100);
  assert.notEqual(tpOff, null);
  const timerPauseBytes = buf.subarray(tpOff, tpOff + 0x20);
  assert.equal(timerPauseBytes.readUInt32LE(0x0c), 0xe0562002, 'subs r2, r6, r2');
  assert.equal(timerPauseBytes.readUInt32LE(0x14), 0xe0922000, 'adds r2, r2, r0');

  // GameFrame_PlaytimePause @0x42f98:
  // 0x42fd4: bl MC_knlCurrentTime
  // 0x42fe8: subs r2, r2, r6
  // 0x42ff0: adds r2, r2, r0
  const ppOff = vaOff(buf, 0x42fe8);
  assert.notEqual(ppOff, null);
  const playtimePauseBytes = buf.subarray(ppOff, ppOff + 0x10);
  assert.equal(playtimePauseBytes.readUInt32LE(0x00), 0xe0522006, 'subs r2, r2, r6');
  assert.equal(playtimePauseBytes.readUInt32LE(0x08), 0xe0922000, 'adds r2, r2, r0');
});

test('S18-R4-01 VM clocks: pauseGameTimer(true) and pausePlayTime(true) bank the intra-frame wall tail', () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  let currentWall = 10000;
  session.setWallClockNow(() => currentWall);

  // Arm a 1-minute chapter timer at wall time 9000
  currentWall = 9000;
  session.game.timer2.loaded = true;
  session.game.timer2.limitMs = 60000;
  session.game.timer2.elapsedMs = 1000;
  session.game.timer2.paused = true;
  session.pauseGameTimer(false); // unpauses and anchors chapterAt at 9000

  // Playtime starts running at 8000
  currentWall = 8000;
  session.game.playTimeMs = 3000;
  session.playTimePaused = true;
  session.pausePlayTime(false); // unpauses and anchors playtimeAt at 8000

  // Frame head 10000 establishes elapsed 1100 and playtime 4000, anchored at 10000
  session._frameHeadAt = 10000;
  session._lastCallClockAnchors.chapterAt = 10000;
  session._lastCallClockAnchors.playtimeAt = 10000;
  session.game.timer2.elapsedMs = 1100;
  session.game.playTimeMs = 4000;
  assert.equal(session.game.timer2.elapsedMs, 1100);
  assert.equal(session.game.playTimeMs, 4000);

  // Intra-frame pause at wall time 10020 for chapter timer:
  currentWall = 10020;
  session.pauseGameTimer(true);
  assert.equal(
    session.game.timer2.elapsedMs,
    1120,
    'pauseGameTimer(true) banks the 20ms tail (1100 + 10020 - 10000 = 1120)',
  );

  // Intra-frame pause at wall time 10021 for playtime:
  currentWall = 10021;
  session.pausePlayTime(true);
  assert.equal(
    session.game.playTimeMs,
    4021,
    'pausePlayTime(true) banks the 21ms tail (4000 + 10021 - 10000 = 4021)',
  );
});

function compileKeyArmScope(session, samples) {
  let sampleIndex = 0;
  const scope = {
    rop2: {
      session, gameplayResumeAt: 0, chapterClockSampleAt: 10000,
      lastClockSampleAt: 10000, playtimePaused: false,
    },
    canvas: { dataset: {} },
    Date: { now: () => samples[sampleIndex++] ?? samples.at(-1) },
    rop2VmFn: (name) => session[name],
    rop2WorldSaveStep: 0,
    rop2KeyLatch: null,
    rop2WorldSavePopupFrame: false,
    saveFlowSelect: () => ({ step: 1, popup: {} }),
    publishRoP2SavePopup: () => {},
    rop2OpenQuickMenu: () => 'quickmenu-refused',
  };
  const quickSaveSrc = extractFunction(APP_SRC, 'rop2WorldQuikSave');
  scope.rop2WorldQuikSave = new Function('scope', `with (scope) { ${quickSaveSrc}; return rop2WorldQuikSave; }`)(scope);
  const keyArmSrc = extractFunction(APP_SRC, 'rop2GameFrameKeyArm');
  const keyArm = new Function('scope', `with (scope) { ${keyArmSrc}; return rop2GameFrameKeyArm; }`)(scope);
  return { keyArm, scope, reads: () => sampleIndex };
}

function keyArmSession() {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.game.playTimeMs = 4000;
  session.game.timer2 = { limitMs: 60000, elapsedMs: 1100, paused: false, loaded: true };
  return session;
}

function memStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

const hexBytes = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));

test('S18-R4-01 host production route: KeyProc 0 folds chapter then playtime before QuikSave_OnMsgOpen, once each', () => {
  // Native GameFrame_KeyProc '0': TimerPause(1) @0x44f6c samples 10020,
  // PlaytimePause(1) @0x44f74 samples 10021 independently, then
  // QuikSave_OnMsgOpen @0x44f7c. The delegated opener must not bank again:
  // TimerPause @0x430c0 is a no-op on an already-paused timer
  // (@0x430dc-@0x430e4).
  const session = keyArmSession();
  const { keyArm, scope, reads } = compileKeyArmScope(session, [10020, 10021]);
  assert.equal(keyArm(0x30), 'quicksave:saving');
  assert.equal(session.game.timer2.elapsedMs, 1120, 'chapter banks 1100 + (10020 - 10000) exactly once');
  assert.equal(session.game.playTimeMs, 4021, 'playtime banks 4000 + (10021 - 10000) at its own sample');
  assert.equal(reads(), 2, 'the delegated QuikSave opener performs no second clock read');
  assert.equal(session.game.timer2.paused, true, 'chapter timer is paused');
  assert.equal(scope.rop2.playtimePaused, true, 'playtime is paused');
});

test('S18-R4-01 host production route: KeyProc 3 banks the signed tail on a backward wall sample', () => {
  // GameFrame_TimerPause @0x4310c-@0x4311c banks elapsed + now - anchor with
  // signed subs/adds and no clamp; currentTime @0x80a14 is ftime-based, so a
  // backward correction (anchor 10000, now 9990) reduces elapsed 1100 -> 1090
  // before QuickMenu_OnMsgOpen @0x44fc8 runs.
  const session = keyArmSession();
  const { scope, reads } = compileKeyArmScope(session, [9990]);
  let pausedAtModal = null;
  scope.rop2OpenQuickMenu = () => { pausedAtModal = session.game.timer2.paused; return 'quickmenu-refused'; };
  const keyArmSrc = extractFunction(APP_SRC, 'rop2GameFrameKeyArm');
  const arm = new Function('scope', `with (scope) { ${keyArmSrc}; return rop2GameFrameKeyArm; }`)(scope);
  assert.equal(arm(0x33), 'quickmenu-refused');
  assert.equal(session.game.timer2.elapsedMs, 1090, 'signed rollback delta is banked, not clamped to zero');
  assert.equal(reads(), 1, 'one clock read for the single TimerPause fold');
  assert.equal(pausedAtModal, true, 'TimerPause(1) ran before QuickMenu_OnMsgOpen');
});

test('S18-R4-01 host production route: KeyProc 0 banks independent signed rollback tails for chapter and playtime (original bug)', () => {
  // ORIGINAL-BUG P2-S18-R4-01: GameFrame_KeyProc '0' calls TimerPause(1)
  // @0x44f6c then PlaytimePause(1) @0x44f74 before QuikSave_OnMsgOpen
  // @0x44f7c; each pause samples MC_knlCurrentTime independently and banks a
  // signed delta (TimerPause @0x4310c-@0x4311c, PlaytimePause
  // @0x42fe8-@0x42ff8, no clamp), so backward samples 9990/9989 against
  // anchor 10000 store 1100 - 10 = 1090 chapter and 4000 - 11 = 3989
  // playtime.
  const session = keyArmSession();
  const { keyArm, scope, reads } = compileKeyArmScope(session, [9990, 9989]);
  assert.equal(keyArm(0x30), 'quicksave:saving');
  assert.equal(session.game.timer2.elapsedMs, 1090, 'chapter banks 1100 + (9990 - 10000)');
  assert.equal(session.game.playTimeMs, 3989, 'playtime banks 4000 + (9989 - 10000) at its own sample, not clamped');
  assert.equal(reads(), 2, 'one independent clock read per pause, none by the delegated opener');
  assert.equal(session.game.timer2.paused, true, 'chapter timer is paused');
  assert.equal(scope.rop2.playtimePaused, true, 'playtime is paused');
});

test('S18-R4-01 host production route: KeyProc 3 keeps a negative elapsed when rollback crosses zero (original bug)', () => {
  // ORIGINAL-BUG P2-S17-R4-03: TimerPause @0x4310c-@0x4311c stores the
  // signed accumulator with no lower bound, so a 1200 ms backward sample
  // (anchor 10000, now 8800) against elapsed 1100 stores -100 before
  // QuickMenu_OnMsgOpen @0x44fc8 runs. Playtime is untouched by KeyProc 3.
  const session = keyArmSession();
  const { scope, reads } = compileKeyArmScope(session, [8800]);
  let pausedAtModal = null;
  scope.rop2OpenQuickMenu = () => { pausedAtModal = session.game.timer2.paused; return 'quickmenu-refused'; };
  const keyArmSrc = extractFunction(APP_SRC, 'rop2GameFrameKeyArm');
  const arm = new Function('scope', `with (scope) { ${keyArmSrc}; return rop2GameFrameKeyArm; }`)(scope);
  assert.equal(arm(0x33), 'quickmenu-refused');
  assert.equal(session.game.timer2.elapsedMs, -100, 'signed rollback across zero is stored (1100 + 8800 - 10000 = -100)');
  assert.equal(session.game.playTimeMs, 4000, 'playtime is untouched by KeyProc 3');
  assert.equal(reads(), 1, 'one clock read for the single TimerPause fold');
  assert.equal(pausedAtModal, true, 'TimerPause(1) ran before QuickMenu_OnMsgOpen');
});

test('S18-R4-01 host production route: puzzle CLR exit after hide/show banks the exit frame once through the production minigameResolve adapter', async () => {
  // Native: MiniGame_KeyProc CLR @0x683c8 -> MiniGame_ExitMiniGame @0x67ee8
  // -> TimerPause(1) @0x67f28 is the sole chapter fold on exit;
  // GameFrame_ShowNotify @0x43154 resumed the chapter behind the intro.
  // Timeline: elapsed 450 paused, show at 100100, intro close slice to
  // 100150 (500), CLR exit slice to 100200 => 550, never 600.
  const ast = parse(APP_SRC, { ecmaVersion: 'latest', sourceType: 'module' });
  let miniResolveSrc = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'Property' && node.method && node.key?.name === 'minigameResolve'
      && APP_SRC.slice(node.start, node.end).includes('chapterClockSampleAt')) {
      miniResolveSrc = APP_SRC.slice(node.start, node.end);
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  walk(ast);
  assert.ok(miniResolveSrc, 'production minigameResolve adapter is extractable');

  const h = await makeHost(7);
  h.sandbox.rop2Session.minigameResolve = new Function('scope', `with (scope) { return ({${miniResolveSrc}}).minigameResolve; }`)(h.sandbox);
  h.setNow(100000);
  await h.mount();
  h.session.game.timer2 = { limitMs: 180000, elapsedMs: 450, paused: true, loaded: true };
  h.setNow(100010);
  h.sandbox.rop2OnAppHide();
  h.setNow(100100);
  h.sandbox.rop2OnAppShow();
  // Native parity P2L9-NAT-01: ShowNotify (and the chapter TimerPause(0)
  // resume anchor) runs in the first resumed host frame.
  await h.sandbox.rop2FrameOwnerOnce(100100);
  h.setNow(100150);
  h.key(KEY.OK);
  h.sandbox.rop2GameSlice(50);
  assert.equal(h.session.game.timer2.elapsedMs, 500, 'intro-close slice banks 50 ms after the show resume');
  h.setNow(100200);
  h.key(KEY.CLR);
  h.sandbox.rop2GameSlice(50);
  await flush();
  assert.equal(h.session.game.timer2.elapsedMs, 550, 'CLR exit frame is banked once by the step owner, not again by the resolve adapter');
  assert.equal(h.getMini(), null, 'the puzzle minigame exited');
});

test('S18-R4-01 native words: PlaytimePause banks with no lower clamp, ForRank keeps negatives, SaveGame folds back and writes record+0x1ea (original bug)', () => {
  const elfPath = locatePack2Elf(ROOT);
  if (!fs.existsSync(elfPath)) return;
  const buf = fs.readFileSync(elfPath);
  const u32 = (va) => {
    const off = vaOff(buf, va);
    assert.notEqual(off, null, `VA 0x${va.toString(16)} must map`);
    return buf.readUInt32LE(off);
  };
  // GameFrame_PlaytimePause @0x42f98: @0x42ff8 strd banks the signed
  // _lPlayTime + now - anchor and @0x42ffc returns at once — no lower clamp.
  assert.equal(u32(0x42ff8), 0xe1cc20f0, 'strd r2, r3, [ip] @0x42ff8');
  assert.equal(u32(0x42ffc), 0xe8bd81f0, 'pop (return, no clamp) @0x42ffc');
  // GameFrame_PlaytimeForRank @0x42ad0: the negative-high-word arm @0x42af4
  // returns the input unchanged; only words above 0x15752618 are clamped.
  assert.equal(u32(0x42af4), 0x1afffffb, 'bne (negative hi -> return input) @0x42af4');
  // GameData_SaveGame @0x41994-0x419b8: @0x419b0 strd folds ForRank back into
  // live _lPlayTime, then @0x419b4 UM_Int64ToByte writes record+0x1ea
  // (@0x419a4 mov r3, #0x1e8, @0x419ac add r3, r3, #2).
  assert.equal(u32(0x419b0), 0xe1c600f0, 'strd r0, r1, [r6] @0x419b0');
  assert.equal(u32(0x419a4), 0xe3a03f7a, 'mov r3, #0x1e8 @0x419a4');
  assert.equal(u32(0x419ac), 0xe2833002, 'add r3, r3, #2 @0x419ac');
  assert.equal(u32(0x419b4), 0xeb00d0e8, 'bl UM_Int64ToByte @0x75d5c @0x419b4');
});

test('S18-R4-01 host production route: KeyProc 0 keeps a negative playtime when rollback crosses zero (original bug)', () => {
  // ORIGINAL-BUG P2-S18-R4-01: PlaytimePause @0x42fe8-@0x42ff8 banks the
  // signed total with no lower bound. Executing the actual ARM KeyProc '0'
  // tail (TimerPause(1) @0x44f6c, PlaytimePause(1) @0x44f74) with chapter
  // 1100 / play 4000 / anchor 10000 and independent samples 5950/5949 stores
  // chapter 1100 + 5950 - 10000 = -2950 and play 4000 + 5949 - 10000 = -51.
  const session = keyArmSession();
  const { keyArm, scope, reads } = compileKeyArmScope(session, [5950, 5949]);
  assert.equal(keyArm(0x30), 'quicksave:saving');
  assert.equal(session.game.timer2.elapsedMs, -2950, 'chapter banks 1100 + (5950 - 10000)');
  assert.equal(session.game.playTimeMs, -51, 'playtime banks 4000 + (5949 - 10000) at its own sample, not floored at zero');
  assert.equal(reads(), 2, 'one independent clock read per pause, none by the delegated opener');
  assert.equal(session.game.timer2.paused, true, 'chapter timer is paused');
  assert.equal(scope.rop2.playtimePaused, true, 'playtime is paused');
});

test('S18-R4-01 save lane: a banked negative playtime survives projection, codec, live fold-back and reload (original bug)', () => {
  // ORIGINAL-BUG P2-S18-R4-01: GameData_SaveGame @0x41994-0x419b8 keeps the
  // signed word end to end — ForRank @0x42ad0 returns -51 unchanged (the
  // @0x42af4 arm), @0x419b0 strd stores it back into live _lPlayTime, and
  // @0x419b4 UM_Int64ToByte writes cdffffffffffffff at record+0x1ea.
  const session = keyArmSession();
  const { keyArm } = compileKeyArmScope(session, [5950, 5949]);
  assert.equal(keyArm(0x30), 'quicksave:saving');
  assert.equal(session.game.playTimeMs, -51, 'production KeyProc 0 banks the negative total first');
  const record = projectRoP2RunRecord(session);
  assert.equal(record.playTimeMs, -51, 'the save projection carries the signed word');
  const bytes = encodeRunSave(record);
  assert.equal(Buffer.from(bytes.subarray(0x1ea, 0x1f2)).toString('hex'), 'cdffffffffffffff', 'record+0x1ea carries -51');
  assert.equal(decodeRunSave(bytes).playTimeMs, -51, 'the codec decodes the signed word');
  const storage = memStorage();
  const adapter = createRoP2SavesAdapter({
    storage,
    publish() {},
    session: {
      saveGameState: () => session.game,
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveItemState: () => ({ itemSlots: [], collSwitch: 0 }),
    },
  });
  adapter.mount();
  assert.equal(adapter.saveRun(), true, 'the production save lane writes');
  assert.equal(session.game.playTimeMs, -51, 'live _lPlayTime keeps -51 after the @0x419b0 strd-back');
  const stored = JSON.parse(storage.map.get(adapter.envelopeKeys.runKey));
  assert.equal(stored.at.slice(0x1ea * 2, 0x1f2 * 2), 'cdffffffffffffff', 'the stored record carries -51 at +0x1ea');
  const reland = applyLoad({}, hexBytes(stored.at), { full: true });
  assert.equal(reland.playTimeMs, -51, 'a full reload installs the signed word verbatim');
});

test('S18-R4-01 codec: clearCount==1 copies the signed playtime into the rank slot; the upper clamp still holds', () => {
  // Native GameData_SaveGame @0x41a50 ldrd+strd copies _lPlayTime into
  // _lRankTime when clearCount == 1 — a negative playtime stays negative in
  // the rank slot — while ForRank @0x42ad0 still clamps words above
  // 0x15752618 (359999000).
  const copied = encodeRunSave({ clearCount: 1, playTimeMs: -51 });
  assert.equal(Buffer.from(copied.subarray(0x1f2, 0x1fa)).toString('hex'), 'cdffffffffffffff', 'rank slot carries the copied -51');
  assert.equal(decodeRunSave(copied).rankTimeMs, -51, 'the rank word decodes signed');
  const clamped = encodeRunSave({ clearCount: 0, playTimeMs: 359999001 });
  assert.equal(Buffer.from(clamped.subarray(0x1ea, 0x1f2)).toString('hex'), '1826751500000000', 'record+0x1ea carries the clamped 359999000');
  assert.equal(decodeRunSave(clamped).playTimeMs, 359999000, 'words above the ForRank bound still clamp');
});

test('S18-R4-01 VM clocks: resumed frames accrue onto a banked negative playtime instead of resetting it (original bug)', () => {
  // ORIGINAL-BUG P2-S18-R4-01: a native resume only re-stamps the anchor
  // (PlaytimePause(0) @0x42fc8 strd), so forward time accrues onto the banked
  // signed total: -51 + 50 = -1.
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.game.playTimeMs = -51;
  assert.equal(session.accruePlayTime(50), -1, 'a positive fold resumes from the negative bank');
  assert.equal(session.game.playTimeMs, -1);
  session.game.playTimeMs = -51;
  session.playTimePaused = false;
  session.tick(50);
  assert.equal(session.game.playTimeMs, -1, 'a resumed game frame accrues onto the negative bank');
});

let cachedS18R401Maps = null;

function s18r401ScenarioSession({ clearCount = 0 } = {}) {
  if (!cachedS18R401Maps) {
    const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
    const scenario = loadRoP2Scenario(mapsJson);
    cachedS18R401Maps = [...scenario.byScene.values()].map((s) => ({
      ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
    }));
  }
  const imgDims = new Map(Array.from({ length: 160 }, (_, i) => [i, { w: 275, h: 206 }]));
  return new RoP2GameSession({
    maps: cachedS18R401Maps, sprites: [], imageDimensions: imgDims, gamePack: ROP2_PACK, clearCount,
  });
}

function settleShippedScene24(session) {
  session.loadMap(24);
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 9000) {
    if (session.error) throw new Error(JSON.stringify(session.error));
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'minigame' || session.wait === 'gameover') throw new Error(`unexpected ${session.wait}`);
    else session.tick(50);
  }
  assert.equal(session.wait, null, 'the shipped SCR_M_24 entry settles at room idle');
  assert.equal(session.funcQueue.length, 0);
  assert.equal(session.error, null);
}

function bankNegativePlaytimeViaKeyProc0(session) {
  session.game.playTimeMs = 4000;
  session.game.timer2 = { limitMs: 60000, elapsedMs: 1100, paused: false, loaded: true };
  const { keyArm, scope, reads } = compileKeyArmScope(session, [5950, 5949]);
  assert.equal(keyArm(0x30), 'quicksave:saving');
  assert.equal(session.game.playTimeMs, -51, 'production KeyProc 0 banks the negative total first (4000 + 5949 - 10000)');
  assert.equal(reads(), 2, 'one independent clock read per pause');
  assert.equal(scope.rop2.playtimePaused, true, 'playtime is paused');
}

/** Production Continue wiring: adapter.loadRun -> installRunSave -> the real
 *  applyRoP2RunLanding from src/app.js -> session.loadMap (the loader-facade
 *  map handoff, GameData_LoadGame -> enter). */
function continueHarness(session, storage) {
  const canvas = { dataset: {} };
  const rop2 = { session, enterScene: (mapId) => session.loadMap(mapId) };
  let landingPromise = null;
  const landingScope = {
    canvas, rop2, Date: { now: () => 200000 },
    importRoP2RunRecord,
    ensureRoP2TimerArt: async () => ({}),
    rop2FrameLastSample: 0, rop2GameStarted: false, rop2PrevWait: null,
    rop2Status() {},
    rop2VmFn: (name) => session[name],
    rop2RepaintAfterTap: async () => session.snapshot(),
  };
  const landingSrc = extractFunction(APP_SRC, 'applyRoP2RunLanding');
  const landing = new Function('scope', `with (scope) { ${landingSrc}; return applyRoP2RunLanding; }`)(landingScope);
  const adapter = createRoP2SavesAdapter({
    storage,
    publish() {},
    session: {
      saveGameState: () => session.game,
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveItemState: () => ({ itemSlots: session.game.itemSlots ?? [], collSwitch: session.game.collSwitch ?? 0 }),
      installRunSave: (decoded, options) => { landingPromise = landing(decoded, options); return landingPromise; },
    },
  });
  adapter.mount();
  return { adapter, canvas, landingDone: () => landingPromise };
}

test('S18-R4-01 Continue: production loadRun -> applyRoP2RunLanding -> enterScene keeps the banked negative playtime and re-saves it (original bug)', async () => {
  // ORIGINAL-BUG P2-S18-R4-01: GameData_LoadGame @0x42834 installs the signed
  // words verbatim (UM_ByteToInt64 @0x42844/@0x4286c, strd @0x42858/@0x4287c,
  // no sign test or floor) and GameFrame_PlaytimeStart @0x43008 only re-stamps
  // the anchor (@0x43018), so the banked -51 survives Continue's map handoff
  // and the next save.
  const session = s18r401ScenarioSession();
  settleShippedScene24(session);
  bankNegativePlaytimeViaKeyProc0(session);
  const storage = memStorage();
  const { adapter, canvas, landingDone } = continueHarness(session, storage);
  assert.equal(adapter.saveRun(), true, 'the production save lane writes');
  const first = JSON.parse(storage.map.get(adapter.envelopeKeys.runKey));
  assert.equal(first.at.slice(0x1ea * 2, 0x1f2 * 2), 'cdffffffffffffff', 'the saved record carries -51 at +0x1ea');
  const decoded = adapter.loadRun({ full: true });
  assert.equal(decoded.run.playTimeMs, -51, 'Continue decodes the signed word');
  await landingDone();
  assert.equal(session.game.playTimeMs, -51, 'live _lPlayTime keeps -51 through the production Continue handoff (LoadGame strd @0x42858 + PlaytimeStart @0x43008)');
  assert.equal(session.game.rankTimeMs, 0, 'the rank word is untouched at clearCount 0');
  assert.equal(canvas.dataset.rop2SaveError, undefined, 'landing completes without rop2SaveError');
  assert.equal(session.error, null, 'no VM error');
  assert.equal(adapter.saveRun(), true, 'the re-save writes');
  assert.equal(session.game.playTimeMs, -51, 'live _lPlayTime keeps -51 after the re-save strd-back (@0x419b0)');
  const second = JSON.parse(storage.map.get(adapter.envelopeKeys.runKey));
  assert.equal(second.at.slice(0x1ea * 2, 0x1f2 * 2), 'cdffffffffffffff', 'the re-saved record still carries -51 at +0x1ea');
});

test('S18-R4-01 Continue at clearCount 1: the copied negative rank word survives the production handoff and re-save (original bug)', async () => {
  // ORIGINAL-BUG P2-S18-R4-01: GameData_SaveGame @0x41a50 copies the signed
  // _lPlayTime into _lRankTime when clearCount == 1, and LoadGame @0x4286c +
  // strd @0x4287c restores the rank word verbatim, so -51/-51 survive Continue.
  const session = s18r401ScenarioSession({ clearCount: 1 });
  assert.equal(session.game.clearCount, 1);
  settleShippedScene24(session);
  bankNegativePlaytimeViaKeyProc0(session);
  const storage = memStorage();
  const { adapter, canvas, landingDone } = continueHarness(session, storage);
  assert.equal(adapter.saveRun(), true, 'the production save lane writes');
  assert.equal(session.game.rankTimeMs, -51, 'clearCount==1 copies the signed playtime into live _lRankTime (@0x41a50)');
  const first = JSON.parse(storage.map.get(adapter.envelopeKeys.runKey));
  assert.equal(first.at.slice(0x1f2 * 2, 0x1fa * 2), 'cdffffffffffffff', 'the saved rank slot carries the copied -51');
  const decoded = adapter.loadRun({ full: true });
  assert.equal(decoded.run.rankTimeMs, -51, 'Continue decodes the signed rank word');
  await landingDone();
  assert.equal(session.game.playTimeMs, -51, 'live _lPlayTime keeps -51 through the Continue handoff');
  assert.equal(session.game.rankTimeMs, -51, 'live _lRankTime keeps -51 through the Continue handoff (strd @0x4287c)');
  assert.equal(canvas.dataset.rop2SaveError, undefined, 'landing completes without rop2SaveError');
  assert.equal(session.error, null, 'no VM error');
  assert.equal(adapter.saveRun(), true, 'the re-save writes');
  const second = JSON.parse(storage.map.get(adapter.envelopeKeys.runKey));
  assert.equal(second.at.slice(0x1ea * 2, 0x1f2 * 2), 'cdffffffffffffff', 'the re-saved record still carries -51 at +0x1ea');
  assert.equal(second.at.slice(0x1f2 * 2, 0x1fa * 2), 'cdffffffffffffff', 'the re-saved rank slot still carries -51 at +0x1f2');
});

test('S18-R4-01 room entry: an ordinary enterMap keeps banked negative playtime and rank totals (original bug)', () => {
  // ORIGINAL-BUG P2-S18-R4-01: no map-load path floors the signed totals
  // (LoadGame strd @0x42858/@0x4287c, PlaytimeStart @0x43008), so an ordinary
  // room change keeps -51/-51 too.
  const session = s18r401ScenarioSession({ clearCount: 1 });
  settleShippedScene24(session);
  bankNegativePlaytimeViaKeyProc0(session);
  const storage = memStorage();
  const { adapter } = continueHarness(session, storage);
  assert.equal(adapter.saveRun(), true, 'the production save lane writes');
  assert.equal(session.game.playTimeMs, -51);
  assert.equal(session.game.rankTimeMs, -51, 'clearCount==1 copies the signed playtime into live _lRankTime');
  session.loadMap(24);
  assert.equal(session.game.playTimeMs, -51, 'an ordinary room entry keeps the banked negative playtime');
  assert.equal(session.game.rankTimeMs, -51, 'an ordinary room entry keeps the banked negative rank word');
  assert.equal(session.error, null, 'no VM error');
});
