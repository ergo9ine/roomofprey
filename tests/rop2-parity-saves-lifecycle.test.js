/** Pack-2 native parity — saves/profile, gameover/ending hand-off, timer
 *  freeze and host lifecycle (audit 2026-09-30).
 *
 * Every behaviour below is pinned to the ARM words of
 * `.analysis/rop2/native/assets/guest/libroomofprey2.arm32` first, then
 * exercised on the real port code:
 *  1. GameFrame_initTimeGameOver @0x435ec removes item TYPES 16..51 and wipes
 *     the NPC rows of the folded BACKDROP slots 7..15 (not scene ids 7..15).
 *  2. GameData_SaveEndSwitch @0x414d4 (the collection QuikSave(1)): stored sob
 *     options preserved / absent-sob defaults, live clamped playtime folded
 *     back into RAM (+ clearCnt==1 rank copy), "at" ALWAYS written (memset arm
 *     @0x41694 branches back @0x416a4), live bag restored from "ia".
 *  3. GameData_SaveGame @0x41750 folds the clamp / rank copy back into RAM.
 *  4. Restart (GameData_LoadGame r0==0, state 2): playtime/rank from the
 *     record, hero/team reset (initForRestart @0x420e4/@0x420ec), map-0
 *     auto-save (@0x426f8 + @0x42698).
 *  5. New Game (state 0): collection wiped (initSwitch @0x408d0 ending bank,
 *     sob endings zeroed @0x422f8), "at" recreated at map 0, rewards kept.
 *  6. EventMgr_tickEvent @0x3fabc-0x3fad0: a script ending with op24's
 *     [em+0x45a] latch goes to the MAIN MENU (LoadFrame lw5); the op70 tail
 *     opens QuikSave(1) (@0x3a97c) whose SaveEndSwitch runs before it.
 *  7. World QuikSave(0) freezes the clocks (@0x44f68-0x44f74, QuikSave_Render
 *     @0x46674 draws GameFrame_Render only).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { parse } from 'acorn';

import {
  decodeRunSave, decodeOptionSave, decodeItemSave, encodeRunSave, encodeItemSave, encodeOptionSave,
  initForRestart, initSwitch, PLAYTIME_CLAMP_MS, RUN_SAVE_BYTES,
} from '../src/game/rop2/saves.js';
import { createRoP2SavesAdapter, projectRoP2RunRecord } from '../src/ui/rop2/host/saves.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { saveFlowSelect, saveFlowTick, saveFlowGate } from '../src/ui/rop2/secondary.js';

const ROOT = new URL('../', import.meta.url);
const BIN = fs.readFileSync(new URL('.analysis/rop2/native/assets/guest/libroomofprey2.arm32', ROOT));
const appSrc = fs.readFileSync(new URL('src/app.js', ROOT), 'utf8');

const u32 = (va) => BIN.readUInt32LE(va); // .text is mapped at file offset == VA
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const GOT = 0x8bd58; // .got sh_addr (file offset 0x8ad58 = VA - 0x1000)
/** The absolute address a `ldr rX,[pc,#imm]` GOT-offset literal names. */
const gotVar = (ldrVa) => {
  const lit = u32(ldrVa + 8 + (u32(ldrVa) & 0xfff));
  return BIN.readUInt32LE(GOT + lit - 0x1000);
};

/* ============================ 1. native words ============================ */

test('native: initTimeGameOver removes item types 51..16 (r0 carries the PRE-decrement r4)', () => {
  assert.equal(u32(0x436e0), 0xe3a04033, 'mov r4,#0x33 @0x436e0');
  assert.equal(u32(0x436e4), 0xe3a00833, 'mov r0,#0x330000 @0x436e4 (first argument 51)');
  assert.equal(u32(0x436e8), 0xe2444001, 'sub r4,r4,#1 @0x436e8 (loop head)');
  assert.equal(branchTarget(0x436f8), 0x57110, 'bl Item_removeItemIndex @0x436f8');
  assert.equal(u32(0x436fc), 0xe1a00804, 'lsl r0,r4,#0x10 @0x436fc (next argument = the decremented r4)');
  assert.equal(u32(0x43700), 0xe350080f, 'cmp r0,#0xf0000 @0x43700 (exit once r4 == 15)');
  // Emulate the loop exactly: arguments passed to Item_removeItemIndex.
  let r4 = 0x33;
  let r0 = 0x330000;
  const args = [];
  do {
    r4 -= 1;
    args.push(r0 >> 16);
    r0 = r4 << 16;
  } while (r0 !== 0xf0000);
  assert.deepEqual([args[0], args.at(-1), args.length], [51, 16, 36], 'types 51..16');
  // Item_removeItemIndex compares TYPES (Item_isSameTypeItem @0x570e0 ldrsh [_bag, slot*2]).
  assert.equal(branchTarget(0x5714c), 0x570e0, 'bl Item_isSameTypeItem @0x5714c');
});

test('native: initTimeGameOver setSwitchNpc m = 7..15 is the backdrop slot getMapSwitchNpc folds', () => {
  assert.equal(u32(0x435f0), 0xe3a06007, 'mov r6,#7 @0x435f0');
  assert.equal(u32(0x43610), 0xe1a02005, 'mov r2,r5 @0x43610 (the m argument)');
  assert.equal(branchTarget(0x43614), 0x4046c, 'bl GameData_setSwitchNpc @0x43614');
  assert.equal(u32(0x43634), 0xe3550601, 'cmp r5,#0x100000 @0x43634 (m < 16)');
  // The op33 writer feeds the SAME argument from Map_getMapBackImgIdx (the backdrop id).
  assert.equal(branchTarget(0x3afa4) === 0x5d2a0 || branchTarget(0x3afa8) === 0x5d2a0
    || branchTarget(0x3afac) === 0x5d2a0 || branchTarget(0x3afb0) === 0x5d2a0, true,
  'op33 kind-3 tail reads Map_getMapBackImgIdx @0x5d2a0 before GameData_setSwitchNpc');
});

test('native: SaveEndSwitch always writes "at", folds the live playtime and restores the live bag', () => {
  assert.equal(branchTarget(0x41558), 0x41694, 'blt @0x41558: no stored "at" -> memset arm');
  assert.equal(branchTarget(0x416a0), 0x1d764, 'memset(buf,0,0x1fc) @0x416a0');
  assert.equal(branchTarget(0x416a4), 0x41568, 'b @0x416a4 back INTO the patch/write path');
  assert.equal(branchTarget(0x4164c), 0x2baf4, 'MX_sdSaveData("at") @0x4164c');
  assert.equal(gotVar(0x415c8), 0x97fa8, 'r7 = &_lPlayTime (the LIVE word)');
  assert.equal(branchTarget(0x415f0), 0x42ad0, 'GameFrame_PlaytimeForRank clamp @0x415f0');
  assert.equal(u32(0x41600), 0xe1c700f0, 'strd r0,r1,[r7] @0x41600: clamp folded back into RAM');
  assert.equal(u32(0x4168c), 0xe1c300f0, 'strd @0x4168c: clearCnt==1 copies playtime into _lRankTime');
  assert.equal(branchTarget(0x41650), 0x40d64, 'GameData_LoadItemData @0x41650');
  assert.equal(branchTarget(0x40da8), 0x57828, 'LoadItemData -> Item_setSaveData @0x40da8 (live bag)');
  assert.equal(branchTarget(0x40dcc), 0x56e38, 'no "ia": Item_createItem @0x40dcc (empty bag)');
  assert.equal(branchTarget(0x41654), 0x40cfc, 'GameData_SaveItemData @0x41654');
  // sob: only bytes 7..10 are copied from _switchEnd; the absent arm seeds defaults.
  assert.equal(gotVar(0x41510), 0xa1464, '_switchEnd copied into the stored sob @0x41510-0x41520');
  assert.equal(u32(0x416d0), 0x13a03001, 'movne r3,#1 @0x416d0 (on/off mode opt0 default 1)');
  assert.equal(u32(0x5c12c), 0xe5c35000, 'MainFrame_Initialize stores _isSndVolOnOffMode = 1 @0x5c12c');
});

test('native: SaveGame folds the clamp back into _lPlayTime and copies it into _lRankTime (clearCnt==1)', () => {
  assert.equal(u32(0x419b0), 0xe1c600f0, 'strd r0,r1,[r6] @0x419b0 (_lPlayTime)');
  assert.equal(u32(0x41a5c), 0xe1c300f0, 'strd r0,r1,[r3] @0x41a5c (_lRankTime)');
});

test('native: LoadGame state 2 keeps the record clocks, re-runs initForRestart and auto-saves; state 0 wipes', () => {
  assert.equal(branchTarget(0x42830), 0x4260c, 'beq @0x42830: only state 0 zeroes the clocks');
  assert.equal(u32(0x42858), 0xe1c300f0, 'strd @0x42858: _lPlayTime from record+0x1ea');
  assert.equal(u32(0x4287c), 0xe1c200f0, 'strd @0x4287c: _lRankTime from record+0x1f2');
  assert.equal(branchTarget(0x426f8), 0x42098, 'state 2: initForRestart again @0x426f8');
  assert.equal(branchTarget(0x42698), 0x41750, 'states 0/2: GameData_SaveGame @0x42698 (the auto-save)');
  // state 0: the stored sob ending bytes are zeroed and rewritten.
  for (const [va, off] of [[0x422f8, 0x256], [0x422fc, 0x253], [0x42300, 0x254], [0x42304, 0x255]]) {
    assert.equal(u32(va), (0xe5cd3000 | off) >>> 0, `strb r3,[sp,#0x${off.toString(16)}] @0x${va.toString(16)} (sob ending byte)`);
  }
  assert.equal(branchTarget(0x42318), 0x2baf4, 'MX_sdSaveData("sob") @0x42318');
  assert.equal(branchTarget(0x426b4), 0x407bc, 'no "at": GameData_initSwitch @0x426b4');
  assert.equal(branchTarget(0x75400), 0x2ba38, 'NewGame confirm: MX_sdRemove("at") @0x75400');
});

test('native: initForRestart zeroes hero/team; initSwitch zeroes the ending bank', () => {
  assert.equal(gotVar(0x420d4), 0x97fa4, '_iCurPlayerIdx');
  assert.equal(u32(0x420e4), 0xe5c24000, 'strb r4,[r2] @0x420e4 (hero := 0)');
  assert.equal(gotVar(0x420e0), 0x97fa5, '_iCurTeamIdx');
  assert.equal(u32(0x420ec), 0xe5c34000, 'strb r4,[r3] @0x420ec (team := 0)');
  assert.equal(gotVar(0x408b8), 0xa1464, '_switchEnd');
  for (const [va, word] of [[0x408d0, 0xe5c24003], [0x408d4, 0xe5c24000], [0x408d8, 0xe5c24001], [0x408dc, 0xe5c24002]]) {
    assert.equal(u32(va), word, `ending byte strb #0 @0x${va.toString(16)}`);
  }
});

test('native: a script ending on op24 selects LoadFrame lw5 (main menu); op70 tail-calls QuikSave(1)', () => {
  assert.equal(u32(0x3efc8), 0xe5c3245a, 'op24 strb r2,[r3,#0x45a] @0x3efc8');
  assert.equal(u32(0x3fac0), 0xe5d3345a, 'tickEvent ldrb r3,[r3,#0x45a] @0x3fac0');
  assert.equal(u32(0x3facc), 0xe3a00005, 'mov r0,#5 @0x3facc');
  assert.equal(branchTarget(0x3fad0), 0x5b598, 'bl LoadFrame_setLoadWhat @0x3fad0');
  assert.equal(branchTarget(0x3faf8), 0x3fabc, 'the _mapToLoad<0 arm also reaches the latch check');
  assert.equal(u32(0x3a974), 0xe3a00001, 'op70 leaf mov r0,#1 @0x3a974');
  assert.equal(branchTarget(0x3a97c), 0x45b08, 'op70 leaf b QuikSave_OnMsgOpen @0x3a97c (tail call)');
  assert.equal(branchTarget(0x46560), 0x414d4, 'ProcessSave state 1 = GameData_SaveEndSwitch @0x46560');
});

test('native: the world QuikSave(0) freezes both clocks and renders GameFrame_Render only', () => {
  assert.equal(u32(0x44f68), 0xe3a00001);
  assert.equal(branchTarget(0x44f6c), 0x430c0, 'TimerPause(1) @0x44f6c');
  assert.equal(u32(0x44f70), 0xe3a00001);
  assert.equal(branchTarget(0x44f74), 0x42f98, 'PlaytimePause(1) @0x44f74');
  assert.equal(branchTarget(0x44f7c), 0x45b08, 'QuikSave_OnMsgOpen(0) @0x44f7c');
  assert.equal(branchTarget(0x46674), 0x45850, 'QuikSave_Render state 0 -> GameFrame_Render (not Process)');
  assert.equal(branchTarget(0x468a4), 0x46690, 'OptMenu_setFirst tail: b OptMenu_saveFile @0x468a4');
});

/* ===================== 1b. the APK's audio device scale ===================== */

/** Minimal zip reader (central directory + raw deflate) for one APK entry. */
function apkEntry(apk, name) {
  let eocd = apk.length - 22;
  while (eocd >= 0 && apk.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  const count = apk.readUInt16LE(eocd + 10);
  let p = apk.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i += 1) {
    const method = apk.readUInt16LE(p + 10);
    const csize = apk.readUInt32LE(p + 20);
    const nlen = apk.readUInt16LE(p + 28);
    const elen = apk.readUInt16LE(p + 30);
    const clen = apk.readUInt16LE(p + 32);
    const local = apk.readUInt32LE(p + 42);
    if (apk.toString('utf8', p + 46, p + 46 + nlen) === name) {
      const start = local + 30 + apk.readUInt16LE(local + 26) + apk.readUInt16LE(local + 28);
      const raw = apk.subarray(start, start + csize);
      return method === 0 ? raw : zlib.inflateRawSync(raw);
    }
    p += 46 + nlen + elen + clen;
  }
  return null;
}

/** Tiny dex index: string/type/method ids + direct/virtual method code. */
function dexIndex(dex) {
  const u32d = (o) => dex.readUInt32LE(o);
  const uleb = (o) => { let r = 0; let s = 0; let b; do { b = dex[o]; o += 1; r |= (b & 0x7f) << s; s += 7; } while (b & 0x80); return [r, o]; };
  const str = (i) => { let [, o] = uleb(u32d(u32d(0x3c) + 4 * i)); const e = dex.indexOf(0, o); return dex.toString('utf8', o, e); };
  const type = (i) => str(u32d(u32d(0x44) + 4 * i));
  const method = (i) => { const o = u32d(0x5c) + 8 * i; return `${type(dex.readUInt16LE(o))}->${str(u32d(o + 4))}`; };
  const code = new Map();
  for (let c = 0; c < u32d(0x60); c += 1) {
    const data = u32d(u32d(0x64) + 32 * c + 24);
    if (!data) continue;
    let o = data;
    const n = [];
    for (let k = 0; k < 4; k += 1) { const [v, next] = uleb(o); n.push(v); o = next; }
    for (let k = 0; k < (n[0] + n[1]) * 2; k += 1) [, o] = uleb(o);
    let midx = 0;
    for (let k = 0; k < n[2] + n[3]; k += 1) {
      if (k === n[2]) midx = 0;
      let diff; let off;
      [diff, o] = uleb(o); [, o] = uleb(o); [off, o] = uleb(o);
      midx += diff;
      if (off) {
        const size = u32d(off + 12);
        code.set(method(midx), Array.from({ length: size }, (_, i) => dex.readUInt16LE(off + 16 + 2 * i)));
      }
    }
  }
  return { method, code };
}

test('native: the APK clamps the guest volume argument to 0..100 and plays v/100 (full gain for any level>0)', () => {
  // Guest side: the per-play volume argument is _iVolumeLevel * 0x14.
  assert.equal(u32(0x7139c), 0xe3a01014, 'SetBgmVolume mov r1,#0x14 @0x7139c');
  assert.equal(u32(0x713a0), 0xe0010190, 'mul r1,r0,r1 @0x713a0');
  assert.equal(branchTarget(0x713a8), 0x7a3e0, 'b MC_mdaClipSetVolume @0x713a8');
  assert.equal(u32(0x71360), 0xe3a01014, 'SetEffectVolume mov r1,#0x14 @0x71360');
  const apkPath = new URL('roomofprey2_64bit_v6.apk', ROOT);
  if (!fs.existsSync(apkPath)) return;
  const apk = fs.readFileSync(apkPath);
  const { method, code } = dexIndex(apkEntry(apk, 'classes.dex'));
  const bridge = 'Lio/github/kimd0/modernroomofprey/AudioBridge;';
  // volume([J)I: array-length; const/16 100; if-nez; return 100; aget-wide
  // args[0]; long-to-int; Math.min(100,v); Math.max(0,v); return.
  const vol = code.get(`${bridge}->volume`);
  assert.deepEqual(vol, [0x4021, 0x0113, 0x0064, 0x0039, 0x0003, 0x010f, 0x0012, 0x0245, 0x0004, 0x2484,
    0x2071, 0x020e, 0x0041, 0x040a, 0x2071, 0x020a, 0x0040, 0x040a, 0x040f]);
  assert.equal(method(0x20e), 'Ljava/lang/Math;->min');
  assert.equal(method(0x20a), 'Ljava/lang/Math;->max');
  // outputGain(I)F: 0 -> 0f; audioOnGainPercent (0 without the manifest key) or v, divided by 100f.
  const gain = code.get(`${bridge}->outputGain`);
  assert.deepEqual(gain.slice(0, 8), [0x0239, 0x0004, 0x0212, 0x020f, 0x0060, 0x0015, 0x0115, 0x42c8], '100.0f = 0x42c80000');
  assert.ok(gain.includes(0x12c9), 'div-float/2addr v2, v1');
  const manifest = apkEntry(apk, 'AndroidManifest.xml');
  const key = Buffer.from('io.github.kimd0.modernroomofprey.AUDIO_ON_GAIN_PERCENT', 'utf8');
  const keyWide = Buffer.from('io.github.kimd0.modernroomofprey.AUDIO_ON_GAIN_PERCENT', 'utf16le');
  assert.equal(manifest.includes(key) || manifest.includes(keyWide), false, 'no gain override meta-data: outputGain = v/100');
});

/* ======================= 2. saves adapter behaviour ====================== */

function memStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}
const hexBytes = (hex) => Uint8Array.from(hex.match(/../g), (p) => Number.parseInt(p, 16));

function liveGame(extra = {}) {
  return {
    clearCount: 0, heroChar: 3, teamIdx: 1, mapId: 40,
    keywordBytes: [5, 6], profileSwitchBytes: [7], listUpCharBytes: [0x40, 0, 0],
    eventBytes: [1, 2, 3], selectBytes: [1], situBytes: [1], charBytes: [1], passCharBytes: [1],
    doorSwitchBytes: [9], npcSwitches: Object.create(null),
    // [round-2 item 8] bag cells hold the u8 type (Item_insertItem
    // `and r4,r4,#0xff; strh` @0x56ee0/@0x56eec), so 130 not s8 -126.
    itemSlots: [20, 130], collSwitch: 1,
    playTimeMs: 5000, rankTimeMs: 700,
    digitKey0: [1, 2, 3], analogKey0: [4, 5, 6, 7],
    timer2: { limitMs: 0, elapsedMs: 0, paused: false, loaded: false, tickAlarmMinutes: -1, tickAlarmEventId: -1 },
    ...extra,
  };
}

function harness(game, profile) {
  const storage = memStorage();
  const published = {};
  const ctx = {
    storage,
    publish: (k, v) => { published[k] = v; },
    session: {
      saveGameState: () => game,
      saveItemState: () => ({ itemSlots: game.itemSlots, collSwitch: game.collSwitch }),
      saveProfileState: () => ({ options: [...profile.options], endings: [...profile.endings], smsAgreeCount: 0 }),
    },
  };
  const adapter = createRoP2SavesAdapter(ctx);
  adapter.mount();
  const keys = adapter.envelopeKeys;
  const readRun = () => {
    const env = JSON.parse(storage.map.get(keys.runKey));
    return { run: decodeRunSave(hexBytes(env.at)), item: decodeItemSave(hexBytes(env.ia)) };
  };
  const readSob = () => decodeOptionSave(hexBytes(JSON.parse(storage.map.get(keys.sobKey)).sob));
  return { storage, published, adapter, keys, readRun, readSob };
}

test('SaveEndSwitch: stored option bytes survive, only the live endings are written', () => {
  const profile = { options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0] };
  const game = liveGame();
  const h = harness(game, profile);
  assert.equal(h.adapter.saveProfile(profile), true);
  // The live options drift from the stored file; an ending unlocks.
  profile.options = [0, 0, 0, 2, 1, 0, 1];
  profile.endings = [1, 0, 0, 2];
  assert.equal(h.adapter.flushCollectionSave(), true);
  const sob = h.readSob();
  assert.deepEqual(sob.options, [1, 1, 1, 4, 0, 1, 0], 'stored option bytes kept (@0x41510 copies bytes 7..10 only)');
  assert.deepEqual(sob.endings, [1, 0, 0, 2], 'live _switchEnd written');
  const json = JSON.parse(h.storage.map.get(h.keys.profileKey));
  assert.deepEqual(json.options, [1, 1, 1, 4, 0, 1, 0], 'the JSON mirror carries the same preserved options');
  assert.deepEqual(json.endings, [1, 0, 0, 2]);
});

test('SaveEndSwitch: an absent sob takes the on/off-mode defaults around the live endings', () => {
  const profile = { options: [0, 0, 0, 2, 1, 0, 1], endings: [8, 0, 0, 0] };
  const h = harness(liveGame(), profile);
  assert.equal(h.adapter.flushCollectionSave(), true);
  assert.deepEqual(h.readSob(), { options: [1, 1, 1, 4, 0, 1, 0], endings: [8, 0, 0, 0], smsAgreeCount: 0 },
    'GameData_SaveEndSwitch @0x416a8-0x41714 defaults (opt0 = 1: _isSndVolOnOffMode)');
});

test('SaveEndSwitch: live clamped playtime (RAM folded) + clearCnt==1 rank copy; stored map/banks kept', () => {
  const profile = { options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0] };
  const game = liveGame({ playTimeMs: 1000, rankTimeMs: 400 });
  const h = harness(game, profile);
  assert.equal(h.adapter.saveRun(), true);
  const before = h.readRun().run;
  game.playTimeMs = PLAYTIME_CLAMP_MS + 5000; // the live word runs on past the save (and past the clamp)
  game.clearCount = 1;
  game.eventBytes = [0xff, 0xff];
  game.mapId = 99;
  assert.equal(h.adapter.flushCollectionSave(), true);
  const after = h.readRun().run;
  assert.equal(after.playTimeMs, PLAYTIME_CLAMP_MS, 'the LIVE playtime, clamped (@0x415e0-0x41604)');
  assert.equal(game.playTimeMs, PLAYTIME_CLAMP_MS, 'clamp folded back into RAM (@0x41600 strd)');
  assert.equal(after.rankTimeMs, PLAYTIME_CLAMP_MS, 'clearCnt==1: the playtime is the rank time');
  assert.equal(game.rankTimeMs, PLAYTIME_CLAMP_MS, '... and lands in _lRankTime RAM (@0x4168c strd)');
  assert.equal(after.clearCount, 1);
  assert.equal(after.mapId, before.mapId, 'map never patched');
  assert.deepEqual(after.eventBytes, before.eventBytes, 'run banks never patched');
});

test('SaveEndSwitch: clearCnt 0 keeps the live rank word; with no stored run the record is still written', () => {
  const profile = { options: [1, 1, 1, 4, 0, 1, 0], endings: [4, 0, 0, 0] };
  const game = liveGame({ playTimeMs: 2500, rankTimeMs: 900, keywordBytes: [3, 1] });
  const h = harness(game, profile);
  assert.equal(h.storage.map.has(h.keys.runKey), false, 'no "at" stored');
  assert.equal(h.adapter.flushCollectionSave(), true);
  assert.ok(h.storage.map.has(h.keys.runKey), 'memset arm @0x41694 -> back into the write @0x416a4');
  const { run, item } = h.readRun();
  assert.equal(run.playTimeMs, 2500);
  assert.equal(run.rankTimeMs, 900, 'clearCnt 0: _lRankTime as it stands in RAM (@0x41618-0x41630)');
  assert.deepEqual(run.keywordBytes.slice(0, 2), [3, 1], 'keyword bank patched into the zeroed record');
  assert.equal(run.mapId, 0, 'every other lane stays the memset zero');
  assert.deepEqual(run.digitKey0, [0, 0, 0]);
  assert.deepEqual(item, { itemSlots: [], collSwitch: 0 }, 'no "ia": Item_createItem empty bag + _switchColl 0 re-saved');
  assert.deepEqual(game.itemSlots, [], 'and that empty bag is the LIVE bag now (@0x40dcc)');
  assert.equal(game.collSwitch, 0, '@0x40de0');
});

test('SaveEndSwitch: the LIVE bag and _switchColl come back from the stored "ia"', () => {
  const profile = { options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0] };
  const game = liveGame({ itemSlots: [4, 7], collSwitch: 5 });
  const h = harness(game, profile);
  assert.equal(h.adapter.saveRun(), true);
  game.itemSlots = [9, 20, 33];
  game.collSwitch = 2;
  assert.equal(h.adapter.flushCollectionSave(), true);
  assert.deepEqual(game.itemSlots, [4, 7], 'Item_setSaveData @0x40da8');
  assert.equal(game.collSwitch, 5, 'strb @0x40dc0');
  assert.deepEqual(h.readRun().item, { itemSlots: [4, 7], collSwitch: 5 }, 'SaveItemData @0x41654 re-saves it');
});

test('SaveGame: clamp + clearCnt==1 rank copy fold back into the live clock words', () => {
  const profile = { options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0] };
  const game = liveGame({ clearCount: 1, playTimeMs: PLAYTIME_CLAMP_MS + 1, rankTimeMs: 3 });
  const h = harness(game, profile);
  assert.equal(h.adapter.saveRun(), true);
  assert.equal(game.playTimeMs, PLAYTIME_CLAMP_MS, '@0x419b0');
  assert.equal(game.rankTimeMs, PLAYTIME_CLAMP_MS, '@0x41a5c');
  const g2 = liveGame({ clearCount: 0, playTimeMs: 1234, rankTimeMs: 3 });
  const h2 = harness(g2, profile);
  assert.equal(h2.adapter.saveRun(), true);
  assert.equal(g2.rankTimeMs, 3, 'clearCnt 0 leaves _lRankTime alone');
});

test('Restart: record clocks, hero/team reset, first-map auto-save', () => {
  const profile = { options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0] };
  const game = liveGame({ playTimeMs: 7777, rankTimeMs: 1111, clearCount: 1, heroChar: 2, teamIdx: 1 });
  game.timer2 = { limitMs: 60000, elapsedMs: 100, paused: true, loaded: true, tickAlarmMinutes: 2, tickAlarmEventId: 9 };
  const h = harness(game, profile);
  assert.equal(h.adapter.saveRun(), true);
  // The abandoned session ran on (clock moved, hero changed) before the menu.
  game.playTimeMs = 99999;
  game.rankTimeMs = 5;
  game.heroChar = 4;
  const decoded = h.adapter.loadRun({ full: false });
  assert.ok(decoded);
  assert.equal(game.playTimeMs, 7777, '_lPlayTime from record+0x1ea (@0x42858)');
  assert.equal(game.rankTimeMs, 7777, '_lRankTime from record+0x1f2 (@0x4287c; the clearCnt==1 save copied it)');
  assert.equal(game.heroChar, 0, 'initForRestart @0x420e4');
  assert.equal(game.teamIdx, 0, 'initForRestart @0x420ec');
  const { run } = h.readRun();
  assert.equal(run.mapId, 0, 'the auto-save lands on the zeroed _curMapNum (@0x42698)');
  assert.equal(run.timerRemainingMs, 0, 'TimerInit');
  assert.equal(run.timerTickTime, -1, 'alarms disarmed');
  assert.equal(run.heroChar, 0);
  assert.equal(run.playTimeMs, 7777);
});

test('New Game: collection wiped, fresh map-0 record, rewards + clearCnt/listUp carried', () => {
  const profile = { options: [1, 1, 1, 4, 0, 1, 0], endings: [0xff, 0x0f, 0, 1] };
  const game = liveGame({ clearCount: 1, listUpCharBytes: [0x50, 0, 0], itemSlots: [20, 130, 132], collSwitch: 6 });
  const h = harness(game, profile);
  assert.equal(h.adapter.saveProfile(profile), true);
  assert.equal(h.adapter.saveRun(), true);
  // The live state at the title differs from the stored run (quit-to-menu).
  Object.assign(game, { clearCount: 0, listUpCharBytes: [], itemSlots: [1, 2], collSwitch: 0, keywordBytes: [9, 9] });
  const liveProfile = { endings: [0xff, 0x0f, 0, 1] };
  assert.equal(h.adapter.beginNewGame(liveProfile), true);
  assert.deepEqual(liveProfile.endings, [0, 0, 0, 0], 'RAM _switchEnd zeroed by initSwitch (@0x408d0-0x408dc)');
  assert.deepEqual(h.readSob().endings, [0, 0, 0, 0], 'stored sob endings zeroed (@0x422f8-0x42318)');
  assert.deepEqual(h.readSob().options, [1, 1, 1, 4, 0, 1, 0], 'options kept');
  assert.deepEqual(game.keywordBytes, [], 'keyword collection wiped');
  assert.deepEqual(game.profileSwitchBytes, [], 'profile collection wiped');
  assert.equal(game.clearCount, 1, 'LoadFrame_Process @0x5b7c0..0x5b7c8 skips GameFrame_newGame @0x45954 once SaveGame @0x41a3c set _isFileExist=1');
  assert.deepEqual(game.listUpCharBytes, [0x50, 0, 0], '_switchListUpChar survives');
  assert.deepEqual(game.itemSlots, [130, 132], 'Item_removeAllExceptCollItem on the STORED bag');
  assert.equal(game.collSwitch, 6, '_switchColl from "ia"[0x18]');
  assert.equal(game.playTimeMs, 0);
  assert.equal(game.heroChar, 0);
  const { run, item } = h.readRun();
  assert.equal(run.mapId, 0, 'map-0 auto-save');
  assert.deepEqual(run.eventBytes, new Array(51).fill(0));
  assert.deepEqual(run.keywordBytes, new Array(42).fill(0));
  assert.equal(run.clearCount, 1, 'the auto-save writes the carried clearCount (@0x42698)');
  assert.deepEqual(item, { itemSlots: [130, 132], collSwitch: 6 });
  // S07-02: GameFrame_newGame @0x45954 is skipped because _isFileExist == 1, so
  // the live clearCount stays 1 and later SaveGame calls write 1 and copy
  // _lPlayTime into _lRankTime (@0x419b8/@0x41a50).
  game.playTimeMs = 250;
  game.rankTimeMs = 0;
  assert.equal(h.adapter.saveRun(), true);
  const later = h.readRun().run;
  assert.equal(later.clearCount, 1, 'subsequent saves preserve the carried live 1');
  assert.equal(later.playTimeMs, 250);
  assert.equal(later.rankTimeMs, 250, 'clearCnt 1: _lPlayTime copied into _lRankTime (@0x41a50)');
});

test('LoadForMainMenu: the stored bag/answers/clear marks become RAM before Restart filters them', () => {
  const profile = { options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0] };
  const game = liveGame({ itemSlots: [3, 131], collSwitch: 2, digitKey0: [-1, -1, -1], clearCount: 1 });
  const h = harness(game, profile);
  assert.equal(h.adapter.saveRun(), true);
  Object.assign(game, { itemSlots: [8, 8], collSwitch: 0, digitKey0: [4, 4, 4], clearCount: 0 });
  assert.equal(h.adapter.loadForMainMenu(), true);
  assert.deepEqual(game.itemSlots, [3, 131]);
  assert.equal(game.collSwitch, 2);
  assert.deepEqual(game.digitKey0, [-1, -1, -1], 'unset 0xFF answer cells stay the port -1');
  assert.equal(game.clearCount, 1);
  assert.ok(h.adapter.loadRun({ full: false }));
  assert.deepEqual(game.itemSlots, [131], 'the stored bag is what Item_removeAllExceptCollItem filters');
});

test('codec: initSwitch mirrors @0x407bc; initForRestart zeroes hero/team (@0x420e4/@0x420ec)', () => {
  const g = liveGame({ showHero: 0x101, keywordAccessStatus: [1, 1, 1, 1] });
  const profile = { endings: [1, 2, 3, 4] };
  initSwitch(g, profile);
  assert.deepEqual(profile.endings, [0, 0, 0, 0]);
  assert.deepEqual([g.keywordBytes, g.profileSwitchBytes, g.eventBytes], [[], [], []]);
  assert.equal(g.showHero, 0);
  assert.deepEqual(g.keywordAccessStatus, [0, 0, 0, 2]);
  assert.deepEqual(g.listUpCharBytes, [0x40, 0, 0], 'listUpChar is not initSwitch\'s');
  const r = liveGame();
  initForRestart(r);
  assert.equal(r.heroChar, 0);
  assert.equal(r.teamIdx, 0);
  // Round trip sanity: the reset state still encodes.
  assert.equal(encodeRunSave({ ...r, mapId: 0 }).length, RUN_SAVE_BYTES);
  assert.equal(encodeItemSave({ itemSlots: [], collSwitch: 0 }).length, 25);
  assert.equal(encodeOptionSave({ options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0], smsAgreeCount: 0 }).length, 12);
});

/* ============================ 3. VM behaviour ============================ */

function freshRoP2() {
  return new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
}

/** Run the interpreter frames until the queue drains (op24 may park one
 *  frame: the native body returns 0 @0x3efd0). */
function drain(s) {
  for (let i = 0; i < 20 && (s.wait === 'yield' || (s.wait === null && s.funcQueue.length > 0)); i += 1) s.tick(50);
}

test('VM: a drained op24 tail hands the frame to the main menu (loadWhat 5, no map)', () => {
  const s = freshRoP2();
  s.funcQueue.push({ id: 900, pc: 0, instructions: [{ opcode: 24, operands: Uint8Array.from([]), offset: 0 }] });
  s.pump();
  drain(s);
  // Frame 1: retirement frame installs LoadFrame 5
  assert.equal(s.wait, 'loader', 'frame 1 parks on wait: "loader"');
  assert.equal(s.pendingLoader?.kind, 5, 'pending loader kind is 5 (main menu)');
  // Frame 2: LoadFrame_Process emits menu handoff (loadWhat 5)
  s.tick(50);
  assert.equal(s.wait, null, 'wait cleared on frame 2');
  const lw5 = s.effects.filter((e) => e.type === 'mapLoad' && e.loadWhat === 5);
  assert.equal(lw5.length, 1, 'EventMgr_tickEvent @0x3fad0 setLoadWhat(5)');
  assert.equal(lw5[0].targetMapId, null, 'no _mapToLoad: the MAIN MENU, not a room');
  assert.equal(s.ev45a, 0, 'latch consumed');
  // Control: a tail without op24 never leaves the room.
  const c = freshRoP2();
  c.funcQueue.push({ id: 901, pc: 0, instructions: [{ opcode: 23, operands: Uint8Array.from([0]), offset: 0 }] });
  c.pump();
  drain(c);
  assert.equal(c.effects.filter((e) => e.type === 'mapLoad').length, 0);
});

test('SP3: in-play minigame frames accrue _lPlayTime (no PlaytimePause caller in minigame paths)', () => {
  // The 7 PlaytimePause @0x42f98 callers touch only notify/menu/quicksave/
  // save-open edges: MiniGame owns none, so _lPlayTime runs through every
  // minigame frame while the port froze it (host slices never tick()).
  const s = freshRoP2();
  s.game.playTimeMs = 12000;
  for (let i = 0; i < 1200; i++) s.advanceGameClock(50, 1);
  assert.equal(s.game.playTimeMs, 72000, '1200 in-play frames x 50 ms');
  assert.equal(s.game.timer2.elapsedMs, 0, 'no chapter timer armed: playtime is independent of it');
  // S02-R5-03: GameFrame_PlaytimePause @0x42f98 accrues signed 64-bit _lPlayTime
  // uncapped; GameFrame_PlaytimeForRank @0x42ad0 clamps only at save time.
  s.game.playTimeMs = PLAYTIME_CLAMP_MS - 25;
  s.advanceGameClock(50, 1);
  assert.equal(s.game.playTimeMs, PLAYTIME_CLAMP_MS + 25);
  assert.equal(decodeRunSave(encodeRunSave(projectRoP2RunRecord(s))).playTimeMs, PLAYTIME_CLAMP_MS);
});

test('SP3: host-owned slices accrue _lPlayTime — quickmenu, minigame dwell, credits — and gameover/credits accrue the chapter', () => {
  // QuickMenu_Render owns frames with no PlaytimePause caller (its '3' arm
  // pauses ONLY the chapter @0x44fc0); minigame intro/result/done dwell and
  // the credits roll likewise run playtime; gameover/credits dwell runs the
  // chapter too (no TimerPause caller there — SP4 owner). The VM never ticks
  // under these owners, so each host slice accrues explicitly.
  const creditsSrc = fs.readFileSync(new URL('../src/ui/rop2/host/credits.js', import.meta.url), 'utf8');
  const gameoverSrc = fs.readFileSync(new URL('../src/ui/rop2/host/gameover.js', import.meta.url), 'utf8');
  assert.match(appSrc, /rop2QmTick\(\); \/\/ MainFrame_Process \+ QuickMenu_Render @0x70bfc[\s\S]{0,500}accruePlayTime/,
    'quickmenu slice accrues playtime');
  assert.match(appSrc, /rop2Session\.minigameAdvanceClock\(sliceMs, null, \{ prePollMs: 0, deferPoll: true \}\);[\s\S]{0,600}accruePlayTime/,
    'minigame non-PLAY slices accrue playtime (PLAY rides mode-1)');
  assert.ok(creditsSrc.includes("'creditsPlayFrame'"), 'credits frames accrue playtime');
  assert.ok(creditsSrc.includes("'creditsChapterFrame'"), 'credits frames accrue the chapter');
  assert.ok(gameoverSrc.includes("'gameoverChapterFrame'"), 'gameover frames accrue the chapter');
  assert.ok(appSrc.includes('creditsPlayFrame(ms)'), 'facade serves the credits playtime seam');
  assert.ok(appSrc.includes('creditsChapterFrame(ms)'), 'facade serves the credits chapter seam');
  assert.ok(appSrc.includes('gameoverChapterFrame(ms)'), 'facade serves the gameover chapter seam');
});

test('VM: a resumed death tail (op15 then op24) ends in the main-menu hand-off', () => {
  const s = freshRoP2();
  s.funcQueue.push({
    id: 902, pc: 0,
    instructions: [
      { opcode: 15, operands: Uint8Array.from([11]), offset: 0 },
      { opcode: 24, operands: Uint8Array.from([]), offset: 2 },
    ],
  });
  s.pump();
  assert.equal(s.wait, 'gameover');
  s.resolveGameOver();
  drain(s);
  // Frame 1: retirement frame installs LoadFrame 5
  assert.equal(s.wait, 'loader', 'frame 1 parks on wait: "loader"');
  assert.equal(s.pendingLoader?.kind, 5, 'pending loader kind is 5');
  // Frame 2: LoadFrame_Process emits menu handoff
  s.tick(50);
  assert.ok(s.effects.some((e) => e.type === 'mapLoad' && e.loadWhat === 5 && e.targetMapId === null));
});

/* ===================== 4. host wiring (app.js sandbox) ==================== */

function functionSource(name) {
  const ast = parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) { found = node; return; }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  walk(ast);
  assert.ok(found, `app.js function ${name} present`);
  return appSrc.slice(found.start, found.end);
}

function hostSandbox() {
  const calls = [];
  const dataset = {};
  const session = { effects: [], endEventToIdle() { calls.push('initTemp'); } };
  let titlePhase = 'start';
  const sandbox = {
    calls, dataset,
    canvas: { dataset },
    rop2: { session, content: { textBanks: { 't/T_SYS': { entries: Array.from({ length: 20 }, (_, i) => `sys${i}`) } } } },
    rop2Menu: { isOpen: () => false, close() { calls.push('menu.close'); } },
    rop2Fx: { seen: 0, lastMap: 7 },
    rop2Host: {
      gameover: { unmount() { calls.push('gameover.unmount'); } },
      credits: { status: () => ({ mounted: false }), unmount() { calls.push('credits.unmount'); } },
      saves: { flushCollectionSave() { calls.push('flushCollectionSave'); return true; } },
      audio: { handle(e) { calls.push(`audio:${e.type}:${e.phase}`); } },
      title: {
        mount() { calls.push('title.mount'); },
        status: () => ({ phase: titlePhase }),
        dismiss() { calls.push('title.dismiss'); titlePhase = 'menu'; },
        paint() {},
      },
    },
    saveFlowSelect, saveFlowTick, saveFlowGate,
    installRoP2MenuFrameRate() { calls.push('installMenuFrameRate'); },
    installRoP2DefaultFrameRate() { calls.push('installDefaultFrameRate'); },
    drainRoP2Audio() { calls.push('drainRoP2Audio'); },
    persistRoP2Profile() { calls.push('persistRoP2Profile'); },
    rop2Status() {},
  };
  const names = ['rop2ReleaseRunInterpreter', 'publishRoP2SavePopup', 'rop2CollectionQuikSaveOpen',
    'rop2CollectionSaveAdvance', 'rop2ReturnToMainMenu', 'rop2ConsumeMenuHandoff', 'rop2WorldSaveModalInput'];
  const src = [
    'var rop2GameStarted = true; var rop2WorldSaveStep = 0; var rop2CollSaveStep = 0; var rop2RunFxSeen = 0;',
    ...names.map(functionSource),
    'this.api = { rop2ConsumeMenuHandoff, rop2CollectionSaveAdvance, rop2WorldSaveModalInput, state: () => ({ rop2GameStarted, rop2CollSaveStep, rop2RunFxSeen }) };',
  ].join('\n');
  vm.runInNewContext(src, sandbox);
  return { ...sandbox, api: sandbox.api, session };
}

test('host: op70 QuikSave writes and its EventMgr lw5 tail hands off WITHOUT a key ack', () => {
  // Native: QuikSave_Render type 1 runs SysMenu_ProcessSave (@0x465f0) and
  // then EventMgr_Render under the popup (@0x4667c -> 0x3fb08). The tail's
  // EventMgr_tickEvent reads em+0x45a (@0x3fac0) and calls
  // LoadFrame_setLoadWhat(5) (@0x3fad0) on the saving-completion frame,
  // replacing QuikSave — QuikSave_KeyPressed is never reached.
  assert.equal(branchTarget(0x465f0), 0x46514, 'QuikSave_Render calls SysMenu_ProcessSave @0x465f0');
  assert.equal(branchTarget(0x4667c), 0x3fb08, 'QuikSave_Render type 1 calls EventMgr_Render @0x4667c');
  assert.equal(u32(0x3fac0), 0xe5d3345a, 'ldrb r3,[r3,#0x45a] @0x3fac0 (menu-return flag)');
  assert.equal(branchTarget(0x3fad0), 0x5b598, 'bl LoadFrame_setLoadWhat @0x3fad0 (r0=5)');
  const h = hostSandbox();
  h.session.effects.push(
    { type: 'ending', endingId: 25 },
    { type: 'quicksavePrompt', endingId: 25 },
    { type: 'bgmStop' },
    { type: 'mapLoad', targetMapId: null, loadWhat: 5 },
  );
  // Frame N: the prompt opens the modal (0x12 popup), the walk holds.
  assert.equal(h.api.rop2ConsumeMenuHandoff(), false);
  assert.equal(h.api.state().rop2CollSaveStep, 3);
  // S17-R3-03: EventMgr_setSwitch @0x3a964..@0x3a980 only installs the popup
  // state inside the op70 EventMgr_Render; QuikSave_Render paints on the next
  // timerCB after ProcessSave 3->2.
  assert.equal(h.dataset.rop2WorldSave, 'idle', 'the op70 frame paints no popup');
  // Frame N+1: ProcessSave 3 -> 2, nothing written; the hand-off still waits.
  h.api.rop2CollectionSaveAdvance();
  assert.equal(h.calls.includes('flushCollectionSave'), false);
  assert.match(h.dataset.rop2WorldSave, /"id":18/, '콜렉션 저장중 (T_SYS 0x12)');
  assert.equal(h.api.rop2ConsumeMenuHandoff(), false);
  // Frame N+2: 2 -> 1 + GameData_SaveEndSwitch; EventMgr's drained tail then
  // takes the lw5 loader in the SAME frame — no ack popup wait.
  h.api.rop2CollectionSaveAdvance();
  assert.ok(h.calls.includes('flushCollectionSave'));
  assert.equal(h.api.state().rop2CollSaveStep, 1);
  // S21-19: the completed 콜렉션 저장완료 popup is presented for exactly one
  // render, then the pending op24 loadWhat-5 tail takes the next frame without
  // a QuikSave_KeyPressed acknowledgement.
  assert.equal(h.api.rop2ConsumeMenuHandoff(), false, 'the completed popup gets its one presentation frame');
  assert.equal(h.api.rop2ConsumeMenuHandoff(), true,
    'the op24 handoff then runs with no key ack (the native tail never waits)');
  assert.equal(h.api.state().rop2GameStarted, false, 'the run left for the menu');
  assert.deepEqual(saveFlowGate(0), { swallow: false, ack: false }, 'the modal is gone after the hand-off');
  assert.equal(h.api.rop2WorldSaveModalInput(), false, 'no ack key/tap is swallowed after the hand-off');
  assert.ok(h.calls.indexOf('flushCollectionSave') < h.calls.indexOf('title.mount'), 'save strictly before the frame switch');
  assert.ok(h.calls.indexOf('drainRoP2Audio') < h.calls.indexOf('audio:menu:open'), 'op24 release lands before the menu BGM');
  assert.ok(h.calls.includes('initTemp'), 'the run interpreter is released (GameFrame_ReleaseRes)');
  assert.equal(h.dataset.rop2MenuLoadWhat, '5');
  assert.equal(h.rop2Fx.lastMap, undefined, 'the next map load re-issues its scene BGM');
});

test('host: a plain lw5 effect returns to the menu immediately; no effect, no hand-off', () => {
  const h = hostSandbox();
  assert.equal(h.api.rop2ConsumeMenuHandoff(), false);
  h.session.effects.push({ type: 'gameoverResolve' }, { type: 'bgmStop' });
  assert.equal(h.api.rop2ConsumeMenuHandoff(), false);
  h.session.effects.push({ type: 'mapLoad', targetMapId: null, loadWhat: 5 });
  assert.equal(h.api.rop2ConsumeMenuHandoff(), true);
  assert.ok(h.calls.includes('title.dismiss'), 'start/confirm phases drive back to the main menu');
});

test('host: world quicksave writes only the run envelope — no sob/profile (native kind-0)', () => {
  // Native SysMenu_ProcessSave @0x46514 kind 0 calls GameData_SaveGame
  // @0x41750 (at + ia via SaveItemData @0x40cfc) and never
  // OptMenu_saveFile @0x46690 anywhere in its body.
  assert.equal(branchTarget(0x4659c), 0x41750, 'ProcessSave kind 0 bl GameData_SaveGame @0x4659c');
  assert.equal(branchTarget(0x41a28), 0x40cfc, 'SaveGame tails SaveItemData @0x41a28');
  const saveFileCalls = [];
  for (let va = 0x46514; va < 0x465e4; va += 4) {
    if ((u32(va) & 0xff000000) === 0xeb000000 && branchTarget(va) === 0x46690) saveFileCalls.push(va);
  }
  assert.deepEqual(saveFileCalls, [], 'ProcessSave never calls OptMenu_saveFile');
  const session = new RoP2GameSession({ maps: [{ id: 0 }], sprites: [], gamePack: ROP2_PACK });
  session.mapId = 24;
  const writes = [];
  const values = new Map();
  const saves = createRoP2SavesAdapter({
    session: {
      saveGameState: () => session.game,
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveItemState: () => ({ itemSlots: session.game.itemSlots ?? [], collSwitch: session.game.collSwitch ?? 0 }),
    },
    storage: {
      getItem: (key) => (values.has(key) ? values.get(key) : null),
      setItem: (key, value) => { writes.push(key); values.set(key, String(value)); },
      removeItem: (key) => { values.delete(key); },
    },
    publish() {},
  });
  let profilePersists = 0;
  const sandbox = {
    saveFlowTick,
    rop2Host: { saves },
    persistRoP2Profile() { profilePersists += 1; },
    publishRoP2SavePopup() {},
    canvas: { dataset: {} },
    runDigest() { return {}; },
  };
  vm.runInNewContext(`var rop2WorldSaveStep = 3; ${functionSource('rop2WorldSaveAdvance')}; this.invoke = rop2WorldSaveAdvance;`, sandbox);
  sandbox.invoke(); // pending 3 -> 2: the popup stands, nothing written
  assert.deepEqual(writes, []);
  sandbox.invoke(); // saving 2 -> 1: the kind-0 write
  const keys = saves.envelopeKeys;
  assert.equal(profilePersists, 0, 'move back means the world quicksave rewrites sob/profile');
  assert.deepEqual(writes, [keys.runKey], 'kind-0 writes the at+ia run envelope only');
});

test('host source: the GMenu save row writes the run pair only — no profile persist (native kind-0)', () => {
  const start = appSrc.indexOf("case 'saveProfile':");
  assert.ok(start >= 0, 'the GMenu save case exists');
  const block = appSrc.slice(start, appSrc.indexOf("case '", start + 1));
  assert.ok(block.includes('saves.saveRun()'), 'the row saves the at+ia run pair');
  assert.ok(!block.includes('persistRoP2Profile'), 'move back means the GMenu save rewrites sob/profile');
});

test('host source: landings never auto-drain; world save freezes the VM; New Game/Restart run the native loaders', () => {
  const runLanding = functionSource('applyRoP2RunLanding');
  const goLanding = functionSource('applyRoP2GameOverLanding');
  assert.doesNotMatch(runLanding, /runToIdle/, 'Continue: the entry chunk plays through the pump');
  assert.doesNotMatch(goLanding, /runToIdle/, 'the rewind / resumed tail plays through the pump');
  assert.match(goLanding, /rop2ConsumeMenuHandoff\(\)/, 'a resumed op24 tail hands off to the menu');
  assert.match(runLanding, /options\.full === false[\s\S]*beginRoP2Opening\(\)/, 'Restart lands on map 0');
  const start = functionSource('startRoP2Run');
  assert.match(start, /saves\.beginNewGame\(rop2\.session\.profile\)/);
  assert.match(start, /saves\.loadForMainMenu\(\)/);
  const slice = functionSource('rop2GameSlice');
  const freeze = slice.indexOf('rop2WorldSaveStep !== 0');
  const tick = slice.indexOf("rop2VmFn('tick')");
  assert.ok(freeze > 0 && tick > freeze, 'the world-save branch owns the frame before the VM tick');
  assert.match(slice, /rop2CollectionSaveAdvance\(\);[\s\S]*rop2ConsumeMenuHandoff\(\);/);
  assert.match(appSrc, /applyRoP2OptionIntents\(null\);\s*\/\/[^\n]*\n\s*\/\/[^\n]*\n\s*persistRoP2Profile\(\);/,
    'first boot writes the default sob (OptMenu_setFirst -> OptMenu_saveFile)');
});
