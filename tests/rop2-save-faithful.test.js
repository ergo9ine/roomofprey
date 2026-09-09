/** RoP2 SAVE-SEAM faithfulness — the caller-to-codec wiring (NOT the codec tables).
 *
 * Pack 3's live defect was invisible to every codec test because the codec was
 * byte-exact and the CALLER fed it the wrong object (202 zero bytes). Pack 2
 * had the same architecture — codec `src/game/rop2/saves.js` plus the seam
 * `saveGameState() { return rop2.session.game; }` (`src/app.js:13193`) feeding
 * `encodeRunSave` (`src/ui/rop2/host/saves.js`) — and the FIRST version of this
 * suite pinned that defect: the live `session.game` missed 15 of the 27 codec
 * fields, all silent-zero, and the restore landed on dead keys.
 *
 * Verdict (FIXED — these tests now assert the CORRECT behaviour, one
 * "a move back would mean" line per pin so the defect cannot be reintroduced
 * quietly): the encode shape is `projectRoP2RunRecord(session)`
 * (`src/ui/rop2/host/saves.js`, pure, shared by `src/app.js` and these tests) —
 * ALL 27 fields sourced (the 8 once-absent fields landed as real lanes on
 * 2026-09-19, .analysis/rop2/sweep-gameover-saves.md; writers the VM still
 * does not model stay fail closed BY NAME, never invented zeros-over). The
 * restore lands on the keys the VM actually reads via `importRoP2RunRecord`
 * (full mode only); the map still travels via the landing's
 * `enterScene(decoded.run.mapId)`.
 *
 * No browser, no storage sweep: pure codec + session objects, plus a
 * read-only peek at the native binary for the record-name anchor.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import {
  RUN_SAVE_FIELDS,
  RUN_SAVE_BYTES,
  encodeRunSave,
  decodeRunSave,
  applyLoad,
  encodeItemSave,
  encodeOptionSave,
} from '../src/game/rop2/saves.js';
import {
  createRoP2SavesAdapter,
  projectRoP2RunRecord,
  importRoP2RunRecord,
} from '../src/ui/rop2/host/saves.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = JSON.parse(fs.readFileSync(
  path.join(HERE, 'fixtures', 'rop2-save-faithful', 'native-at-spot.json'), 'utf8'));
const NATIVE_LIB = path.join(HERE, '..', '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');

/** The 8 codec fields that WERE zeros ("absent lanes"); since the seam-audit
 *  sweep they are LANED — live container / live bank / live scalars / catalog
 *  derivation — with every still-unported writer fail closed BY NAME. */
const SEAM_LANED_8 = Object.freeze([
  'mapTitleIdx', 'miniMapIdx',
  'npcBytes', 'eachMapSituBytes', 'keywordAccessStatus', 'showHero',
  'playTimeMs', 'rankTimeMs',
]);

/** The 19 codec fields the projection has always sourced from live VM state. */
const SEAM_SOURCED_19 = Object.freeze([
  'digitKey0', 'analogKey0', 'mapId', 'heroChar', 'teamIdx', 'clearCount', 'compPercent',
  'charBytes', 'keywordBytes', 'profileSwitchBytes', 'selectBytes', 'eventBytes',
  'doorBytes', 'passCharBytes', 'situBytes', 'listUpCharBytes',
  'timerRemainingMs', 'timerTickTime', 'timerTickEvtNum',
]);

function freshRoP2() {
  return new RoP2GameSession({ maps: [], sprites: [], gamePack: ROP2_PACK, clearCount: 0 });
}

/** A played session: map, team, doors, chapter timer + alarms all live. */
function playedRoP2() {
  const session = freshRoP2();
  session.mapId = 89;
  session.game.heroChar = 2;
  session.game.teamIdx = 4; // op27 GameData_setTeamIdx @0x3ef44 (vm-rop2.js:769)
  session.game.doorSwitchBytes = [0xab, 0xcd];
  session.game.timer2.limitMs = 600000;
  session.game.timer2.elapsedMs = 12500;
  session.game.timer2.paused = false;
  session.game.timer2.loaded = true;
  session.game.timer2.tickAlarmMinutes = 9;
  session.game.timer2.tickAlarmEventId = 44;
  return session;
}

/* ------------------------------------------------- seam field coverage --- */

test('SEAM: saveRunRecord projection carries all 27 codec fields from live state', () => {
  // The seam under test is src/app.js saveRunRecord() → projectRoP2RunRecord.
  // A move back (handing session.game raw to encodeRunSave) would mean 15 of
  // these 27 keys missing and every one silent-zero.
  const session = playedRoP2();
  const rec = projectRoP2RunRecord(session);
  assert.deepEqual(
    Object.keys(rec).sort(),
    RUN_SAVE_FIELDS.map((f) => f.name).sort(),
    'projection must speak every codec field, no more, no fewer',
  );
  assert.equal(RUN_SAVE_FIELDS.length, SEAM_SOURCED_19.length + SEAM_LANED_8.length);
  assert.equal(rec.mapId, 89, 'mapId comes from session.mapId, never game.mapId');
  assert.equal(rec.teamIdx, 4);
  assert.deepEqual(rec.doorBytes.slice(0, 2), [0xab, 0xcd], 'doorBytes is doorSwitchBytes renamed');
  assert.equal(rec.timerRemainingMs, 587500, 'remaining = limitMs - elapsedMs');
  assert.equal(rec.timerTickTime, 9);
  assert.equal(rec.timerTickEvtNum, 44);
});

test('SEAM: door bits project from doorSwitchBytes; the codec reads doorBytes (name mismatch fixed at the seam)', () => {
  const session = freshRoP2();
  assert.ok('doorSwitchBytes' in session.game, 'live door bank is doorSwitchBytes (state2.js)');
  assert.ok(!('doorBytes' in session.game), 'nothing ever creates game.doorBytes');
  assert.ok(RUN_SAVE_FIELDS.some((f) => f.name === 'doorBytes' && f.offset === 0x18b && f.width === 63));
  session.game.doorSwitchBytes = [0xab, 0xcd];
  const rec = projectRoP2RunRecord(session);
  assert.deepEqual(rec.doorBytes.slice(0, 2), [0xab, 0xcd]);
  // A move back (dropping the rename) would mean 63 zero bytes at 0x18B here.
  const bytes = encodeRunSave(rec);
  assert.equal(bytes[0x18b], 0xab);
  assert.equal(bytes[0x18c], 0xcd);
});

test('SEAM: the 8 former zero fields project LIVE (lanes landed; unported writers fail closed BY NAME)', () => {
  const session = playedRoP2();
  const rec = projectRoP2RunRecord(session);
  for (const name of SEAM_LANED_8) {
    assert.ok(name in rec, `projection must still speak ${name}`);
  }
  // No catalogued map under mapId 89 (maps: []) -> the title/mini stamps fall
  // through to the live absent value 0; the byte-exact derivations are pinned
  // in rop2-save-seam-faithful.test.js (LANE D1/D6).
  assert.equal(rec.mapTitleIdx, 0, 'unknown scene header, unknown rop2RoomId -> 0');
  assert.equal(rec.miniMapIdx, 0);
  assert.deepEqual(rec.npcBytes, new Array(251).fill(0), 'empty live container packs to the memset-zero bank (native @0x4176c base)');
  assert.deepEqual(rec.eachMapSituBytes, new Array(7).fill(0), 'native-init zeros while the op77 mirror is unported (BY NAME)');
  // The seed question is SETTLED: _iKeywordAccessStatus @0xa2c90 starts at
  // {0,0,0,2} (GameData_initSwitch @0x4094c-0x40964, BEFORE the LoadGame
  // auto-save @0x42698/@0x426b4), so the honest record byte for a port run is
  // the seed — the old all-zero projection wrote bytes NO phone run ever had.
  assert.deepEqual(rec.keywordAccessStatus, [0, 0, 0, 2], 'native init seed, not an invention (@0x4094c)');
  assert.equal(rec.showHero, 0, 'native init 0 (@0x408f4) while the op22 tail is unported (BY NAME)');
  assert.equal(rec.playTimeMs, 0, 'gameTimeMs is the select-wait clock, REFUSED for _lPlayTime (BY NAME: no world fold ported)');
  assert.equal(rec.rankTimeMs, 0, 'no _lRankTime store exists yet — restored values survive via applyLoad');
  // A move back (writing [0,0,0,0] again, or substituting the select clock,
  // or bag-length counters) would mean bytes no phone record ever carried.
  session.game.playTimeMs = 1000;
  assert.equal(projectRoP2RunRecord(session).playTimeMs, 1000, 'a live accumulator (once ported) projects through the lane unchanged');
});

/* ------------------------------------------- sourced => native bytes ----- */

test('SEAM: a played projection encodes at native offsets — ticks disarmed as 0xFF', () => {
  const session = freshRoP2(); // disarmed alarms (-1/-1) + no timer + no map
  const bytes = encodeRunSave(projectRoP2RunRecord(session));
  assert.equal(bytes.length, RUN_SAVE_BYTES);
  assert.equal(bytes[0x1fa], 0xff, 'timerTickTime: disarmed -1, NOT the old silent 0');
  assert.equal(bytes[0x1fb], 0xff, 'timerTickEvtNum: disarmed -1, NOT 0');
  // A move back (raw session.game) would mean 0x00/0x00 here — an ARMED-looking
  // alarm the native never wrote.
  assert.deepEqual([...bytes.slice(0x1e2, 0x1ea)], new Array(8).fill(0), 'no timer => remaining 0');
  assert.deepEqual([...bytes.slice(0x1ea, 0x1fa)], new Array(16).fill(0), 'play/rank times: honest zeros');
  // The lock sentinels are still the only other nonzero content of a fresh save:
  assert.deepEqual([...bytes.slice(0, 7)], [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
});

test('SEAM: compPercent is recomputed pure (native @0x740ec), never stored, never side-effecting', () => {
  const session = freshRoP2();
  assert.equal(projectRoP2RunRecord(session).compPercent, 0, 'empty collections => 0%');
  session.profile.endings = [0xff, 0xff, 0xff, 0xff]; // all 30 ending bits open
  assert.equal(projectRoP2RunRecord(session).compPercent, 10, 'floor(100*30/285) = 10');
  // A move back (storing game.compPercent raw, or calling applyCollectionRewards
  // here) would mean a stale percent — or ITEMS GRANTED as a side effect of saving.
  const bagBefore = [...session.game.itemSlots];
  projectRoP2RunRecord(session);
  assert.deepEqual(session.game.itemSlots, bagBefore, 'projection never inserts (Proc fold-in refused)');
  assert.equal(encodeRunSave(projectRoP2RunRecord(session))[0x00d], 10);
});

/* ------------------------------------------- restore lands on live keys - */

const fromHex = (hex) => Uint8Array.from(hex.match(/../g), (p) => Number.parseInt(p, 16));

test('RESTORE: importRoP2RunRecord installs the VM-read keys; dead game.* writes stay harmless', () => {
  const session = playedRoP2();
  const record = fromHex(FIXTURE.atHex); // native-positioned bytes, NOT an encoder product
  const decoded = decodeRunSave(record);
  applyLoad(session.game, record, { full: true });
  importRoP2RunRecord(session, { run: decoded }, { full: true });
  // Live installs (effect decided by the READER):
  assert.deepEqual(session.game.doorSwitchBytes.slice(0, 2), decoded.doorBytes.slice(0, 2),
    'doorSwitchBytes (what getSwitchDoor reads) carries the record bank');
  assert.equal(session.game.timer2.limitMs, decoded.timerRemainingMs, 'timer2 re-armed with remaining');
  assert.equal(session.game.timer2.elapsedMs, 0, 'fresh limit, nothing accrued');
  assert.equal(session.game.timer2.paused, true, 'GameFrame_loadTimer @0x431cc arrives PAUSED');
  assert.equal(session.game.timer2.loaded, true);
  assert.equal(session.game.timer2.tickAlarmMinutes, decoded.timerTickTime);
  assert.equal(session.game.timer2.tickAlarmEventId, decoded.timerTickEvtNum);
  assert.equal(session.game.heroChar, decoded.heroChar, 'applyLoad still owns the 12 carried banks');
  // The map travels ONLY via the landing handoff (applyRoP2RunLanding →
  // enterScene), which this pins as a contract, not a VM call:
  assert.equal(decoded.mapId, 89, 'decoded.run.mapId feeds enterScene (src/app.js landing)');
  assert.equal(session.game.timerRemainingMs, decoded.timerRemainingMs,
    'applyLoad dead write coexists harmlessly — nothing reads game.timerRemainingMs');
  // A move back (dropping the import call) would mean timer2/doorSwitchBytes/
  // alarms untouched here while the save LOOKED successful.
});

test('RESTORE: restart mode installs nothing (native @0x42798 carries over, no timer/ticks/banks)', () => {
  const session = playedRoP2();
  const beforeTimer = { ...session.game.timer2 };
  const beforeDoors = [...session.game.doorSwitchBytes];
  const record = fromHex(FIXTURE.atHex);
  applyLoad(session.game, record, { full: false });
  importRoP2RunRecord(session, { run: decodeRunSave(record) }, { full: false });
  assert.deepEqual(session.game.timer2, beforeTimer, 'chapter timer untouched on restart');
  assert.deepEqual(session.game.doorSwitchBytes, beforeDoors, 'door bank untouched on restart');
  // A move back (importing unconditionally) would mean a restart resurrecting
  // the saved chapter timer and doors — a run that cannot be restarted.
});

/* ------------------------------------------- round trip, populated banks - */

function fakeStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('ROUND TRIP: save → wipe → reload returns the populated banks through the storage seam', () => {
  const storage = fakeStorage();
  const published = {};
  const live = playedRoP2();
  live.game.keywordBytes = [0xab, 0xcd];
  live.game.itemSlots = [104, 26];
  live.game.collSwitch = 3;
  const ctx = {
    storage,
    publish: (k, v) => { published[k] = String(v); },
    session: {
      saveRunRecord: () => projectRoP2RunRecord(live),
      saveGameState: () => live.game,
      saveItemState: () => ({ itemSlots: live.game.itemSlots, collSwitch: live.game.collSwitch }),
      installRunSave: (decoded, opts) => {
        importRoP2RunRecord(live, decoded, { full: opts?.full !== false });
        live.mapId = decoded.run.mapId; // the landing's enterScene, mirrored headlessly
      },
    },
  };
  const saves = createRoP2SavesAdapter(ctx);
  assert.equal(saves.saveRun(), true);
  // Wipe: fresh boot state (nothing survives except what the record carries).
  const wiped = freshRoP2();
  ctx.session.saveRunRecord = () => projectRoP2RunRecord(wiped);
  ctx.session.saveGameState = () => wiped.game;
  ctx.session.saveItemState = () => ({ itemSlots: wiped.game.itemSlots, collSwitch: wiped.game.collSwitch });
  ctx.session.installRunSave = (decoded, opts) => {
    importRoP2RunRecord(wiped, decoded, { full: opts?.full !== false });
    wiped.mapId = decoded.run.mapId;
  };
  const back = saves.loadRun({ full: true });
  assert.ok(back, 'loadRun round-trips');
  assert.equal(wiped.mapId, 89, 'map returns via the landing contract');
  assert.deepEqual(wiped.game.doorSwitchBytes.slice(0, 2), [0xab, 0xcd], 'door bank returns');
  assert.equal(wiped.game.timer2.limitMs, 587500, 'chapter remaining returns, paused');
  assert.equal(wiped.game.timer2.paused, true);
  assert.equal(wiped.game.timer2.tickAlarmMinutes, 9, 'tick alarm returns');
  assert.equal(wiped.game.timer2.tickAlarmEventId, 44);
  assert.equal(wiped.game.teamIdx, 4);
  assert.equal(wiped.game.heroChar, 2);
  assert.deepEqual(wiped.game.keywordBytes.slice(0, 2), [0xab, 0xcd], 'carried bank returns');
  assert.deepEqual(wiped.game.itemSlots, [104, 26], 'bag returns via applyItemLoad');
  // A move back (raw session.game through the adapter) would mean map 0,
  // doors zeroed, timer off, alarms -1-lost-to-0 here — the 508 B / 7-sentinel
  // save this suite originally pinned.
});

test('ROUND TRIP (native-anchored): projection writes native positions — fixture bytes, never encoder product', () => {
  // The fixture was poked at raw numeric offsets from spec-port/saveload.md
  // Step 2 — never through encodeRunSave — so matching its bytes anchors the
  // PROJECTION against the NATIVE layout, not against itself. (A port that
  // writes and reads its own wrong layout round-trips perfectly; this is the
  // assertion that would catch it.)
  const session = freshRoP2();
  const native = decodeRunSave(fromHex(FIXTURE.atHex));
  session.mapId = native.mapId; // 89
  session.game.teamIdx = native.teamIdx; // 4
  session.game.doorSwitchBytes = [...native.doorBytes];
  session.game.timer2.limitMs = native.timerRemainingMs; // 0x11223344
  session.game.timer2.elapsedMs = 0;
  session.game.timer2.tickAlarmMinutes = native.timerTickTime; // -1
  session.game.timer2.tickAlarmEventId = native.timerTickEvtNum; // 44
  const bytes = encodeRunSave(projectRoP2RunRecord(session));
  const want = fromHex(FIXTURE.atHex);
  assert.equal(bytes[0x007], want[0x007], 'mapId @0x07 (GameData_SaveGame record+0x07)');
  assert.equal(bytes[0x00b], want[0x00b], 'teamIdx @0x0B');
  assert.deepEqual([...bytes.slice(0x18b, 0x18b + 63)], [...want.slice(0x18b, 0x18b + 63)],
    'door bank @0x18B (memcpy record+0x18b,0x3f)');
  assert.deepEqual([...bytes.slice(0x1e2, 0x1ea)], [...want.slice(0x1e2, 0x1ea)],
    'timerRemainingMs i64 LE @0x1E2 (UM_Int64ToByte @0x75d5c)');
  assert.equal(bytes[0x1fa], 0xff, 'tick s8 -1 @0x41a04');
  assert.equal(bytes[0x1fb], want[0x1fb], 'tickEvtNum @0x41a0c');
  // Independent LE check (no codec involved): 0x11223344 little-endian.
  assert.deepEqual([...bytes.slice(0x1e2, 0x1e6)], [0x44, 0x33, 0x22, 0x11]);
  // A move back here would mean ANY of these slices diverging from the fixture
  // while the pure-codec round trip still passed — the exact survival mode of
  // this defect through three suites.
});

/* ------------------------------------------- native-anchored assertions -- */

test('NATIVE ANCHOR: hand-poked record (spec offsets, GameData_SaveGame @0x41750) decodes exact', () => {
  // The fixture was poked at raw numeric offsets from spec-port/saveload.md
  // Step 2 — never through encodeRunSave — so this asserts the CODEC against
  // the NATIVE layout, not against itself.
  const record = fromHex(FIXTURE.atHex);
  assert.equal(record.length, 508);
  const d = decodeRunSave(record);
  for (const [k, v] of Object.entries(FIXTURE.expect)) assert.deepEqual(d[k], v, k);
  assert.deepEqual([...record.slice(0x1e0, 0x1e2)], [0x81, 0x02], 'showHero u16 LE @0x41970');
  assert.equal(record[0x1fa], 0xff, 'tick s8 -1 @0x41a04');
  // Full-width banks re-encode byte-identically through the trusted layout:
  assert.deepEqual([...encodeRunSave({ ...d, clearCount: 0 })].slice(0x090, 0x090 + 251), [...record.slice(0x090, 0x090 + 251)]);
});

test('NATIVE ANCHOR: record names live at spec file offsets in libroomofprey2.arm32', () => {
  const lib = fs.readFileSync(NATIVE_LIB);
  const ascii = (off, len) => [...lib.subarray(off, off + len)].map((v) => String.fromCharCode(v)).join('');
  assert.equal(ascii(0x859b8, 2), 'at', 'SD record "at" @0x859b8');
  assert.equal(ascii(0x86080, 2), 'ia', 'SD record "ia" @0x86080');
  assert.equal(ascii(0x86088, 3), 'sob', 'SD record "sob" @0x86088');
});

/* ------------------------------------------- seams that are NOT broken --- */

test('SEAM (control): item seam carries both codec fields; profile seam degrades to sms 0', () => {
  // src/app.js saveItemState -> { itemSlots, collSwitch }: complete.
  const session = freshRoP2();
  session.game.itemSlots = [104, 26];
  session.game.collSwitch = 3;
  const item = { itemSlots: session.game.itemSlots ?? [], collSwitch: session.game.collSwitch ?? 0 };
  assert.equal(encodeItemSave(item).length, 25);
  // src/app.js saveProfileState -> exportProfile() = { version, endings[4],
  // options[7] } (vm-rop2.js:2042): no smsAgreeCount key, but the adapter calls
  // encodeOptionSave({ smsAgreeCount: 0, ...p }) (host/saves.js), and the
  // codec defaults a missing sms byte to 0 = native _iDidAgreeSmsCnt EXCLUDED.
  // sms 0 is consent-correct, not a defect.
  const exported = session.exportProfile();
  assert.equal(exported.options.length, 7);
  assert.equal(exported.endings.length, 4);
  assert.equal(encodeOptionSave(exported).length, 12, 'missing smsAgreeCount defaults to 0, no throw');
  assert.equal(encodeOptionSave(exported)[11], 0);
});
