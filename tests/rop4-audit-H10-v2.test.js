/** AUDIT H10 (pack-4 V2 post-landing fixes) — regression proof.
 *
 * One pin per V2 finding this job lands (marker `[p4-H10]`). Every native
 * claim cites `.analysis/rop4/native/libroomofprey4.arm32`; derivations in
 * `.analysis/rop4/audit/H10-v2.md`. Re-derived before landing — the V2 record
 * is checked against the bytes, not trusted.
 *
 *  - V2-D1 / V2-A2  ending-id36-store-not-persisted / kgame-save-side-unpersisted
 *      The KGame save side is NOT unknown: `FS_SaveSGameData @0x8ef00` (misnamed)
 *      writes the per-slot 'SP'/'_a' 9-byte record (gd+0x1890 play-time u64 +
 *      gd+0x192E id-36 all-clear byte) — the exact inverse of `FS_LoadKGameData
 *      @0x8f820`. Landed as the `kgame4` checkpoint lane; op111 id-36 stamps it.
 *  - V2-C1  save-slot-unlock-gate-unmodelled
 *      `SelSaveSlotFrame::isSaveAbleSlot @0xc84d8`: slot 0 free @0xc8528, slots
 *      1/2 gated on `GetBuyItem(gd,0,slot-1) @0x91404` (gd+0x1845 bit slot-1),
 *      slot>2 rejected @0xc84f4. Landed as `isSaveAbleSlot4` + a derived picker
 *      gate in app.js.
 *  - V2-A1  chapter-timer-dur-fire-kills-running-script
 *      The plain `DrawTimer` DUR arm `@0x922fc` fires through CheckAndDoEvent
 *      `@0x88eb8` with NO StopScript — only the QTE sub-arm `@0x92908` (FreeQTE
 *      `@0x8482c`, head `bl @0x847e8`) and minigame `@0x92914` stop it. Fixed
 *      `fireTimerDurThreshold` to keep the running script on the plain arm.
 *  - V2-A4  situB-consumer-unmodelled
 *      `Scene::ObjectAutoSet @0xa7ba0` (from `Scene::LoadScene`, `bl @0xab570`)
 *      tail-calls `CheckSituSwOn @0x935d4` -> `GetEachSituSwitch(gd+0x376,
 *      GetMapFileIdx @0xa70d8) @0x90aa8` -> `SetSituDraw @0x93e1c`. Landed the
 *      VM-side gate `checkSituSwOn4` / `situDrawOn4`.
 *  - V2-D2  stopscript-relabel-test-census-stale
 *      `@0x847e8` = `EventMgr::StopScript` (one-instruction tail `b @0x9fbbc`),
 *      real `FreeQTE @0x8482c`. Landed the label fix in the timer test + census.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { ROP4_SAVED_LANES, diffRoP4Checkpoint, saveRoP4Slot, loadRoP4Slot } from '../src/game/rop4/save4.js';
import {
  isSaveAbleSlot4, checkSituSwOn4, getSwitchSituB4, setSwitchSituB4,
} from '../src/game/rop4/state4.js';
import { ROP4_TIMER4 } from '../src/game/rop4/timer4.js';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '..', '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));

function branchTarget(at) {
  const word = BIN.readUInt32LE(at);
  const op = (word >> 24) & 0xf;
  assert.ok(op === 0x0a || op === 0x0b, `@0x${at.toString(16)} is not a B/BL (${word.toString(16)})`);
  let imm = (word & 0x00ffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

function synthMap(id, funcHex = '11', mapFile = null) {
  const m = {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
  if (mapFile !== null) m.mapFile = mapFile;
  return m;
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function memStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
}

/* ---------------- V2-D1 / V2-A2  ending-id36 KGame persistence ---------------- */

test('V2-D1: FS_SaveSGameData @0x8ef00 is the KGame save side (9-byte record = FS_LoadKGameData inverse)', () => {
  // The save reads the SAME per-slot 'SP'/'_a' path the load reads and writes
  // gd+0x1890 (encode u64) + gd+0x192E (byte 8). Prove the record-shape pairing
  // through the branch structure the two functions share.
  // Load: read 9B (@0x8f874 bl @0xd2abc) -> decrypt (@0x8f888 bl @0x3ed00) ->
  //       decode (@0x8f8a0 bl @0xd279c) -> strd [gd+0x1890] @0x8f8ac.
  assert.equal(branchTarget(0x8f874), 0xd2abc, 'load file-read gate @0xd2abc');
  assert.equal(branchTarget(0x8f888), 0x3ed00, 'load DES decrypt @0x3ed00');
  // Save: path @0x8ef28 bl @0xdb988, PausePlayTime @0x8ef54 bl @0x919ac,
  //       encode @0x8ef70 bl @0xd2734, encrypt @0x8ef90 bl @0x3edb8, write.
  assert.equal(branchTarget(0x8ef54), 0x919ac, 'save folds play-time via PausePlayTime @0x919ac');
  assert.equal(branchTarget(0x8ef70), 0xd2734, 'save encodes the gd+0x1890 u64 @0xd2734');
  assert.equal(branchTarget(0x8ef90), 0x3edb8, 'save DES-encrypts the 9 bytes @0x3edb8');
  // SetSwitchEnd id-36 -> gd+0x192E writer: `bl Set2BitSwitch @0x92fa8` (bank),
  // then `strbeq #1,[gd+0x192E]` @0x92fc4 (id==0x24 && value==1).
  assert.equal(branchTarget(0x92fa8), 0x8fea8, 'SetSwitchEnd writes the 2-bit ending bank @0x8fea8');
});

test('V2-D1: op111 id-36 stamps the KGame byte and it survives save -> Continue', () => {
  assert.ok(ROP4_SAVED_LANES.includes('kgame4'), 'the kgame4 lane rides the checkpoint');
  const s = freshSession([synthMap(900, '6f24')]); // op111(36) entry chunk
  s.loadMap(900);
  assert.equal(s.game.kgame4.allClear192E, 1, 'op111 id-36 -> gd+0x192E := 1 (@0x92fc4)');
  s.tick(); // TickMovie 111 DEFAULT @0x86d30 releases the yield -> room idle
  assert.equal(s.wait, null);
  const storage = memStorage();
  saveRoP4Slot(storage, s, { slot: 1 });
  const fresh = freshSession([synthMap(900, '11')]); // no ending in the fresh map
  assert.equal(fresh.game.kgame4.allClear192E, 0, 'fresh defaults the byte to 0 (FS_InitKGameData @0x8f748)');
  loadRoP4Slot(storage, fresh, { slot: 1 });
  assert.equal(fresh.game.kgame4.allClear192E, 1, 'the id-36 all-clear survives a save -> Continue');
});

test('V2-D1: a non-36 op111 does not stamp gd+0x192E; legacy (lane-absent) re-defaults', () => {
  const s = freshSession([synthMap(902, '6f13')]); // op111(19)
  s.loadMap(902);
  assert.equal(s.game.kgame4.allClear192E, 0, 'id 19 unlocks the bank but never the id-36 byte');
  s.tick();
  const cp = s.exportRoP4Checkpoint();
  assert.equal(cp.kgame4.allClear192E, 0);
  const back = freshSession([synthMap(902, '11')]);
  back.game.kgame4.allClear192E = 1;
  const legacy = structuredClone(cp);
  delete legacy.kgame4;
  back.importRoP4Checkpoint(legacy);
  assert.equal(back.game.kgame4.allClear192E, 0, 'a legacy record without the lane re-defaults (read-miss -> FS_InitKGameData)');
});

test('V2-D1: diffRoP4Checkpoint names a drifting kgame4 lane', () => {
  const s = freshSession([synthMap(903, '11')]);
  s.enterMap(903);
  s.game.kgame4.allClear192E = 1;
  s.game.kgame4.playTimeMs = 12345;
  const a = s.exportRoP4Checkpoint();
  const b = structuredClone(a);
  b.kgame4 = { playTimeMs: 0, allClear192E: 0 };
  assert.ok(diffRoP4Checkpoint(a, b).includes('kgame4'), 'drift names kgame4');
});

test('V2-D1: kgame4Record/installKGame4Record fail closed on bad domain', () => {
  const s = freshSession([synthMap(904, '11')]);
  s.enterMap(904);
  assert.throws(() => s.installKGame4Record({ playTimeMs: -5, allClear192E: 0 }), /non-negative ms u64/);
  assert.throws(() => s.installKGame4Record({ playTimeMs: 0, allClear192E: 256 }), /u8 \(gd\+0x192E\)/);
  s.installKGame4Record({ playTimeMs: 900000, allClear192E: 1 });
  assert.equal(s.game.kgame4.playTimeMs, 900000);
  assert.equal(s.game.kgame4.allClear192E, 1);
});

/* ---------------- V2-C1  save-slot unlock gate ---------------- */

test('V2-C1: isSaveAbleSlot4 models @0xc84d8 (slot 0 free, 1/2 buy-gated, >2 rejected)', () => {
  const g = { buyFlagCash4: 0 };
  assert.equal(isSaveAbleSlot4(g, 0), true, 'slot 0 unconditionally saveable (mov r0,#1 @0xc8528)');
  assert.equal(isSaveAbleSlot4(g, 1), false, 'slot 1 locked until gd+0x1845 bit 0 (@0xc8510 -> @0x91404)');
  assert.equal(isSaveAbleSlot4(g, 2), false, 'slot 2 locked until gd+0x1845 bit 1');
  g.buyFlagCash4 = 0b01;
  assert.equal(isSaveAbleSlot4(g, 1), true, 'bit 0 set -> slot 1 saveable (field==1 @0xc8518)');
  assert.equal(isSaveAbleSlot4(g, 2), false, 'slot 2 still locked');
  g.buyFlagCash4 = 0b10;
  assert.equal(isSaveAbleSlot4(g, 1), false, 'bit 1 does NOT open slot 1');
  assert.equal(isSaveAbleSlot4(g, 2), true, 'bit 1 set -> slot 2 saveable');
  assert.equal(isSaveAbleSlot4(g, 3), false, 'slot 3 rejected (mov r0,#0 @0xc84f4, cmp #2 @0xc84ec)');
  assert.equal(isSaveAbleSlot4(g, -1), false, 'negative never saveable');
});

test('V2-C1: the run-only cash buy flag never rides the checkpoint (matches cash-file-only)', () => {
  const s = freshSession([synthMap(910, '11')]);
  s.enterMap(910);
  s.game.buyFlagCash4 = 0b11;
  const cp = s.exportRoP4Checkpoint();
  assert.ok(!('buyFlagCash4' in cp), 'gd+0x1845 is cash-file-only — not a run checkpoint lane');
});

/* ---------------- V2-A1  DUR fire keeps the running script ---------------- */

test('V2-A1: the plain DrawTimer DUR fire keeps the running script (no StopScript @0x922fc)', () => {
  const s = freshSession([synthMap(920, '11')]);
  s.loadMap(920);
  const t = s.game.insTimer4;
  t.runFlag = 1; t.accMs = 20000; t.baseMs = 0; t.durSs = 10; t.expiryEvt = 3;
  s.nowMs4 = 15000; // remaining 5000 <= 10000 -> DUR arm fires
  // A live room script is running when the clock crosses the threshold.
  s.funcQueue = [{ pc: 0, instructions: [{ opcode: 44, operands: [], offset: 0 }], id: 'live' }];
  s.wait = 'delay';
  const fired = s.fireTimerDurThreshold(t);
  assert.equal(fired, true);
  assert.ok(s.funcQueue.length > 0, 'the running script SURVIVES the plain DUR fire');
  assert.ok(!s.effects.some((e) => e.type === 'scriptStopped'), 'no StopScript on the plain arm');
  assert.equal(s.game.insTimer4.runFlag, 1, 'the clock survives (no TimerOff)');
  assert.equal(t.durSs, -1, 'durSs consumed (@0x92358)');
  assert.equal(t.expiryEvt, 0xff, 'event cell consumed (@0x92370)');
  const dur = s.effects.find((e) => e.via === 'drawTimerDurThreshold');
  assert.equal(dur.keepScript, true, 'the DUR effect records keepScript on the plain arm');
  assert.equal(s.rop4PendingGoto, 3, 'the programmed event is deferred (rop4PendingGoto)');
  assert.equal(s.wait, 'yield');
});

test('V2-A1: the QTE sub-arm still stops the script (FreeQTE @0x8482c head @0x847e8)', () => {
  const s = freshSession([synthMap(921, '11')]);
  s.loadMap(921);
  const t = s.game.insTimer4;
  t.runFlag = 1; t.accMs = 20000; t.baseMs = 0; t.durSs = 10; t.expiryEvt = 3;
  s.nowMs4 = 15000;
  s.qte = { gameIdx: 1 };
  s.funcQueue = [{ pc: 0, instructions: [{ opcode: 44, operands: [], offset: 0 }], id: 'live' }];
  s.wait = 'qte';
  s.fireTimerDurThreshold(t);
  assert.equal(s.qte, null, 'the QTE session is freed (@0x8482c)');
  assert.equal(s.funcQueue.length, 0, 'FreeQTE head StopScript @0x847e8 clears the running script');
  assert.ok(s.effects.some((e) => e.type === 'scriptStopped'), 'scriptStopped recorded on the QTE arm');
  assert.equal(s.effects.find((e) => e.via === 'drawTimerDurThreshold').keepScript, false);
});

test('V2-A1: @0x847e8 is StopScript (tail b @0x9fbbc), the real FreeQTE is @0x8482c', () => {
  assert.equal(branchTarget(0x847e8), 0x9fbbc, '@0x847e8 = EventMgr::StopScript tail-calls Interpreter::stopScript @0x9fbbc');
  assert.equal(branchTarget(0x84834), 0x847e8, 'FreeQTE @0x8482c head calls StopScript @0x847e8 @0x84834');
});

/* ---------------- V2-A4  situ-B consumer (SetSituDraw at scene load) ---------------- */

test('V2-A4: enterMap reads the situ-B bit at the map-file index (ObjectAutoSet -> CheckSituSwOn @0x935d4)', () => {
  const s = freshSession([synthMap(930, '11', 0x12)]); // mapFile 0x12 = 18
  s.enterMap(930);
  assert.equal(s.game.situSelect4, 18, 'GetMapFileIdx @0xa70d8 mirrors to situSelect4');
  assert.equal(s.game.situDrawOn4, 0, 'no situ-B bit set -> SetSituDraw off');
  assert.ok(s.effects.some((e) => e.type === 'situDraw' && e.on === 0), 'situDraw effect emitted at scene load');
  setSwitchSituB4(s.game, 18, 1);
  assert.equal(checkSituSwOn4(s.game), 1, 'CheckSituSwOn @0x935d4 reads GetEachSituSwitch(gd+0x376,18) @0x90aa8');
  s.enterMap(930);
  assert.equal(s.game.situDrawOn4, 1, 're-entering the map re-runs ObjectAutoSet and the gate flips on');
});

test('V2-A4: checkSituSwOn4 ignores situ-B bits at other map indices', () => {
  const g = { situSelect4: 5, situBBytes4: [] };
  setSwitchSituB4(g, 6, 1);
  assert.equal(getSwitchSituB4(g, 6), 1);
  assert.equal(checkSituSwOn4(g), 0, 'bit 6 is not the current map-file (5) gate');
});

/* ---------------- V2-D2  StopScript/FreeQTE relabel ---------------- */

test('V2-D2: the stale FreeQTE@0x847e8 labels are corrected (census + test strings)', () => {
  const timerTest = fs.readFileSync(path.join(ROOT, 'rop4-timer-hud-faithful.test.js'), 'utf8');
  assert.ok(!/FreeQTE @0x847e8/.test(timerTest), 'no "FreeQTE @0x847e8" left in the timer test');
  assert.ok(/StopScript @0x847e8/.test(timerTest), 'the timer test names @0x847e8 StopScript');
  const census = fs.readFileSync(path.join(ROOT, 'fixtures', 'rop4-surface-census', 'surfaces.json'), 'utf8');
  assert.ok(!/FreeQTE @0x847e8/.test(census), 'no "FreeQTE @0x847e8" left in the surface census');
  assert.ok(/StopScript @0x847e8/.test(census), 'the census names @0x847e8 StopScript');
});
