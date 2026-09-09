/**
 * S02-R5-03: Playtime is capped while accruing instead of when saving.
 *
 * Native references (libroomofprey2.arm32):
 * - GameFrame_PlaytimePause @0x42f98:
 *   0x42fd4 calls MC_knlCurrentTime; 0x42fe8..0x42ffc adds signed 64-bit
 *   (now - anchor) to _lPlayTime with no upper clamp.
 * - GameFrame_PlaytimeForRank @0x42ad0..0x42b08:
 *   caps signed 64-bit playtime above 0x15752618 (359999000 ms, 99:59:59).
 * - GameData_SaveGame @0x41750 (0x41994..0x419b4) and
 *   GameData_SaveEndSwitch @0x414d4 (0x415e0..0x41604):
 *   load _lPlayTime, call GameFrame_PlaytimeForRank, strd the capped word back
 *   to live _lPlayTime, and serialize record+0x1ea.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { loadRoP2Scenario, backgroundName } from '../src/game/rop2/scenario.js';
import { loadManifest } from '../src/resources/assets.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { decodeRunSave, PLAYTIME_CLAMP_MS } from '../src/game/rop2/saves.js';
import { createRoP2SavesAdapter, projectRoP2RunRecord } from '../src/ui/rop2/host/saves.js';
import { createRealRoP2HostContext } from './helpers/rop2-mini-host.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');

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
    const pVaddr = buf.readUInt32LE(off + 0x08);
    const pMemsz = buf.readUInt32LE(off + 0x14);
    const pOffset = buf.readUInt32LE(off + 0x04);
    if (va >= pVaddr && va < pVaddr + pMemsz) return pOffset + (va - pVaddr);
  }
  return null;
}

function createMemoryStorage() {
  const map = new Map();
  return {
    map,
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
  };
}

function bootShippedScene2Idle() {
  const mapsJson = JSON.parse(fs.readFileSync(path.join(ASSETS, 'maps.json'), 'utf8'));
  const manifestJson = JSON.parse(fs.readFileSync(path.join(ASSETS, 'manifest.json'), 'utf8'));
  const scenario = loadRoP2Scenario(mapsJson);
  const manifest = loadManifest(manifestJson, 'assets2/');
  const imageDimensions = new Map();
  for (const room of scenario.byRoom.values()) {
    const rec = manifest.recordByName.get(backgroundName(room.imageId));
    const img = rec ? manifest.imageById.get((rec.imageIds ?? [])[0]) : null;
    if (img) imageDimensions.set(room.imageId, { w: img.width, h: img.height });
  }
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s,
    id: s.sceneId,
    conditions: s.conditions,
    functions: s.functions,
    strings: s.strings,
  }));
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(2);
  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0 || session.entrySettle) && guard < 400) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'acquisition') session.dismissAcquisition();
    else if (session.wait === 'loader') session.resolveLoader();
    else session.tick(50);
  }
  assert.equal(session.wait, null, 'scene 2 drained to room exploration');
  session.entrySettle = false;
  session.playTimePaused = false;
  session._playtimePausedByModal = false;
  return session;
}

function decodeStoredAt(storage) {
  for (const raw of storage.map.values()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.at === 'string') {
        return decodeRunSave(Uint8Array.from(Buffer.from(parsed.at, 'hex')));
      }
    } catch { /* non-JSON entry */ }
  }
  assert.fail('expected stored run-save envelope with "at" record');
}

test('S02-R5-03 native words: PlaytimePause @0x42f98 is uncapped; PlaytimeForRank @0x42ad0 caps at SaveGame/SaveEndSwitch', () => {
  const elfPath = locatePack2Elf(ROOT);
  if (!fs.existsSync(elfPath)) return;
  const buf = fs.readFileSync(elfPath);

  // GameFrame_PlaytimePause @0x42fe8..0x42ffc stores signed _lPlayTime + now - anchor directly.
  const ppOff = vaOff(buf, 0x42fe8);
  assert.notEqual(ppOff, null);
  assert.equal(buf.readUInt32LE(ppOff + 0x00), 0xe0522006, '0x42fe8: subs r2, r2, r6');
  assert.equal(buf.readUInt32LE(ppOff + 0x08), 0xe0922000, '0x42ff0: adds r2, r2, r0');
  assert.equal(buf.readUInt32LE(ppOff + 0x10), 0xe1cc20f0, '0x42ff8: strd r2, r3, [ip]');
  assert.equal(buf.readUInt32LE(ppOff + 0x14), 0xe8bd81f0, '0x42ffc: pop {r4..r8, pc} (no ForRank call)');

  // GameFrame_PlaytimeForRank @0x42ad0..0x42b08 literal pool @0x42b08 = 0x15752618 (359999000).
  const frLitOff = vaOff(buf, 0x42b08);
  assert.notEqual(frLitOff, null);
  assert.equal(buf.readUInt32LE(frLitOff), PLAYTIME_CLAMP_MS, '0x42b08: 0x15752618');

  // GameData_SaveEndSwitch @0x415f0 -> PlaytimeForRank @0x42ad0, 0x41600 strd live bank.
  const sesOff = vaOff(buf, 0x415f0);
  assert.notEqual(sesOff, null);
  assert.equal(buf.readUInt32LE(sesOff + 0x00), 0xeb000536, '0x415f0: bl GameFrame_PlaytimeForRank');
  assert.equal(buf.readUInt32LE(sesOff + 0x10), 0xe1c700f0, '0x41600: strd r0, r1, [r7] (_lPlayTime)');

  // GameData_SaveGame @0x419a0 -> PlaytimeForRank @0x42ad0, 0x419b0 strd live bank.
  const sgOff = vaOff(buf, 0x419a0);
  assert.notEqual(sgOff, null);
  assert.equal(buf.readUInt32LE(sgOff + 0x00), 0xeb00044a, '0x419a0: bl GameFrame_PlaytimeForRank');
  assert.equal(buf.readUInt32LE(sgOff + 0x10), 0xe1c600f0, '0x419b0: strd r0, r1, [r6] (_lPlayTime)');
});

test('S02-R5-03 shipped SCR_M_02 exploration + idle hide rollback + saveRun preserves peak above cap minus rollback', () => {
  const session = bootShippedScene2Idle();
  assert.equal(session.game.timer2.limitMs, 0, 'shipped scene 2 has no chapter timer');

  let wallNow = 100000;
  session.setWallClockNow(() => wallNow);
  session.game.playTimeMs = 10000;
  session.playTimePaused = false;

  const h = createRealRoP2HostContext({
    src: APP_SRC,
    session,
    initialPumpTs: wallNow,
    extraScope: {
      rop2FlushDeferredInputs: () => {},
      rop2ApplyNetworkCadence: () => {},
      rop2WorldNavStale: () => false,
      rop2WorldNav: null,
      rop2GameFrameKeyProcFrame: () => {},
      rop2ReplayLatchedWorldOk: () => {},
      rop2WorldOkDue: false,
      rop2PollRoomTimerAfterInput: () => false,
    },
  });
  h.sandbox.rop2.playtimePaused = false;
  h.sandbox.rop2.lastClockSampleAt = wallNow;
  h.sandbox.rop2.gameplayResumeAt = 0;

  // Accrue 360,000,000 ms across both tick/advanceGameClock and accruePlayTime
  // (equivalent to 100 hours in an unpaused exploration room).
  wallNow += 180000000;
  h.setNow(wallNow);
  session.frameSampleAt = wallNow;
  h.sandbox.rop2GameSlice(180000000);
  assert.equal(session.game.playTimeMs, 180010000);

  wallNow += 180000000;
  h.setNow(wallNow);
  session.accruePlayTime(180000000);
  h.sandbox.rop2.lastClockSampleAt = wallNow;

  // Peak before hide is 360,010,000 ms (uncapped during accrual).
  assert.equal(session.game.playTimeMs, 360010000, 'accrued peak retains excess above 359999000');

  // Automatic/system wall-clock rollback of -30,000 ms right before HideNotify.
  wallNow -= 30000;
  h.setNow(wallNow);
  h.sandbox.rop2OnAppHide();
  assert.equal(session.game.playTimeMs, 359980000, 'hide pause subtracts 30000 from uncapped 360010000');

  // Resume and persist through the real save adapter (GameData_SaveGame @0x41750).
  const storage = createMemoryStorage();
  const saves = createRoP2SavesAdapter({
    storage,
    session: {
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveGameState: () => session.game,
      saveItemState: () => ({ itemSlots: session.game.itemSlots ?? [], collSwitch: session.game.collSwitch ?? 0 }),
      saveProfileState: () => ({ options: session.rop2Options, endings: session.profile.endings }),
    },
  });
  assert.equal(saves.saveRun(), true);
  const decoded = decodeStoredAt(storage);
  assert.equal(decoded.playTimeMs, 359980000, 'saved playtime is 359980000, not 359969000');
  assert.equal(session.game.playTimeMs, 359980000);
});

test('S02-R5-03 saveRun and saveEndSwitch still clamp >359999000 ms and fold back into live _lPlayTime', () => {
  const session = bootShippedScene2Idle();
  session.game.clearCount = 1;
  session.game.playTimeMs = 10000;
  session.advanceGameClock(360000000, 1);
  assert.equal(session.game.playTimeMs, 360010000, 'live bank exceeds 359999000 before save');

  const storage = createMemoryStorage();
  const saves = createRoP2SavesAdapter({
    storage,
    session: {
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveGameState: () => session.game,
      saveItemState: () => ({ itemSlots: session.game.itemSlots ?? [], collSwitch: session.game.collSwitch ?? 0 }),
      saveProfileState: () => ({ options: session.rop2Options, endings: session.profile.endings }),
    },
  });

  // GameData_SaveGame @0x419a0..0x419b4 + @0x41a50..0x41a5c
  assert.equal(saves.saveRun(), true);
  assert.equal(session.game.playTimeMs, PLAYTIME_CLAMP_MS, 'SaveGame folds clamped 359999000 into live _lPlayTime');
  assert.equal(session.game.rankTimeMs, PLAYTIME_CLAMP_MS, 'SaveGame copies clamped playtime into _lRankTime for clearCount===1');
  assert.equal(decodeStoredAt(storage).playTimeMs, PLAYTIME_CLAMP_MS);
  assert.equal(decodeStoredAt(storage).rankTimeMs, PLAYTIME_CLAMP_MS);

  // Accrue past the clamp again and verify GameData_SaveEndSwitch @0x415f0..0x41604.
  session.accruePlayTime(25000);
  assert.equal(session.game.playTimeMs, PLAYTIME_CLAMP_MS + 25000);
  session.game.rankTimeMs = 1234;
  assert.equal(saves.flushCollectionSave(), true);
  assert.equal(session.game.playTimeMs, PLAYTIME_CLAMP_MS, 'SaveEndSwitch folds clamped 359999000 into live _lPlayTime');
  assert.equal(session.game.rankTimeMs, PLAYTIME_CLAMP_MS, 'SaveEndSwitch copies clamped playtime into _lRankTime for clearCount===1');
  assert.equal(decodeStoredAt(storage).playTimeMs, PLAYTIME_CLAMP_MS);
});
