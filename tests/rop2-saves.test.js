/** RoP2 save CODEC tests — src/game/rop2/saves.js (pure; no session, no storage).
 *
 * Pins the three native record layouts field-by-field against the second
 * source `.analysis/rop2/spec-port/saveload.md` (GameData_SaveGame @0x41750 /
 * GameData_LoadGame @0x42298 / GameData_LoadForMainMenu @0x40df4), proves
 * byte-exact encode/decode round-trips, BOTH native load modes of applyLoad
 * (r0!=0 full restore vs the Restart carry-over-only body @0x42798), the
 * explicit do-not-persist list, and a regression that names every field the
 * current vm-rop2.js:1082 JSON-clone checkpoint omits so it can never be
 * dropped again.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  RECORD_NAMES,
  RUN_SAVE_BYTES,
  ITEM_SAVE_BYTES,
  OPTION_SAVE_BYTES,
  PLAYTIME_CLAMP_MS,
  RUN_SAVE_FIELDS,
  RUN_SAVE_FIELD_BY_NAME,
  RUN_SAVE_NOT_PERSISTED,
  ITEM_SAVE_FIELDS,
  OPTION_SAVE_FIELDS,
  RESTART_CARRYOVER_FIELDS,
  FIELDS_CURRENT_CHECKPOINT_OMITS,
  encodeRunSave,
  decodeRunSave,
  applyLoad,
  encodeItemSave,
  decodeItemSave,
  applyItemLoad,
  ITEM_RECORD_MAX_TYPE,
  COLL_ITEM_MIN,
  COLL_ITEM_MAX,
  encodeOptionSave,
  decodeOptionSave,
  defaultOptionSave,
} from '../src/game/rop2/saves.js';

/* ------------------------------------------------------------------ tables -- */

/** Second source: the spec Step-2 table (offset, width) — cited anchors below. */
const EXPECTED_RUN_LAYOUT = Object.freeze([
  ['digitKey0', 0x000, 3],        // _iDigitKey_0 @0x8d4c4; body 0x417a8-0x41868
  ['analogKey0', 0x003, 4],       // _iAnalogKey_0 @0x8d4bc
  ['mapId', 0x007, 1],            // (u8)_curMapNum; read -> _mapToLoad @0x423a4
  ['mapTitleIdx', 0x008, 1],
  ['miniMapIdx', 0x009, 1],
  ['heroChar', 0x00A, 1],         // _iCurPlayerIdx @0x97fa4
  ['teamIdx', 0x00B, 1],          // _iCurTeamIdx
  ['clearCount', 0x00C, 1],       // _iClearCnt; restart-restore @0x427a4
  ['compPercent', 0x00D, 1],      // recomputed @0x740ec then stored @0x41858
  ['charBytes', 0x00E, 3],        // strh @0x41868 + strb @0x41864
  ['keywordBytes', 0x011, 42],    // memcpy @0x4183c (#0x2a)
  ['profileSwitchBytes', 0x03B, 23], // memcpy @0x41878 (#0x17)
  ['selectBytes', 0x052, 11],     // memcpy @0x4188c (#0xb)
  ['eventBytes', 0x05D, 51],      // memcpy @0x418a0 (#0x33)
  ['npcBytes', 0x090, 251],       // memcpy @0x418b4 (#0xfb)
  ['doorBytes', 0x18B, 63],       // memcpy @0x418c4-0x418d0 (#0x3f)
  ['passCharBytes', 0x1CA, 3],    // strh @0x418dc + strb @0x41908
  ['situBytes', 0x1CD, 5],        // memcpy @0x418fc (5)
  ['eachMapSituBytes', 0x1D2, 7], // memcpy @0x41920 (7)
  ['keywordAccessStatus', 0x1D9, 4], // memcpy @0x41938 (4)
  ['listUpCharBytes', 0x1DD, 3],  // @0x4197c strb
  ['showHero', 0x1E0, 2],         // strh @0x41970 (u16)
  ['timerRemainingMs', 0x1E2, 8], // GameFrame_getTimerLimit @0x41980 + UM_Int64ToByte
  ['playTimeMs', 0x1EA, 8],       // @0x4199c-0x419b0, clamped @0x42ad0
  ['rankTimeMs', 0x1F2, 8],       // @0x419b8/@0x41a50/@0x419d8
  ['timerTickTime', 0x1FA, 1],    // strb @0x41a04 (s8)
  ['timerTickEvtNum', 0x1FB, 1],  // strb @0x41a0c (s8)
]);

test('run-save table: 27 fields, every offset+width cited, exactly the spec layout', () => {
  assert.equal(RUN_SAVE_FIELDS.length, EXPECTED_RUN_LAYOUT.length);
  const actual = RUN_SAVE_FIELDS.map((f) => [f.name, f.offset, f.width]);
  assert.deepEqual(actual, EXPECTED_RUN_LAYOUT.map(([n, o, w]) => [n, o, w]));
  let off = 0;
  for (const f of RUN_SAVE_FIELDS) {
    assert.equal(f.offset, off, `${f.name} must sit contiguous at 0x${off.toString(16)}`);
    assert.match(f.cite, /@0x[0-9a-f]{4,6}/, `${f.name} must cite a native address`);
    assert.ok(typeof f.session === 'string' && f.session.length > 0, `${f.name} must name the session field`);
    off += f.width;
  }
  assert.equal(off, RUN_SAVE_BYTES); // gap-free, ends at 0x1FB+1 = 0x1FC
  assert.equal(RUN_SAVE_BYTES, 508);
  assert.equal(RUN_SAVE_FIELD_BY_NAME.doorBytes.offset, 0x18B);
});

test('record identities: names "at"/"ia"/"sob" @0x859b8/@0x86080/@0x86088 with native sizes', () => {
  assert.deepEqual({ ...RECORD_NAMES }, { at: 'at', ia: 'ia', sob: 'sob' });
  assert.equal(ITEM_SAVE_BYTES, 0x19);
  assert.equal(OPTION_SAVE_BYTES, 0x0c);
  assert.equal(PLAYTIME_CLAMP_MS, 0x15752618);
  assert.deepEqual(ITEM_SAVE_FIELDS.map((f) => [f.name, f.offset, f.width]), [['itemSlots', 0x00, 24], ['collSwitch', 0x18, 1]]);
  assert.deepEqual(OPTION_SAVE_FIELDS.map((f) => [f.name, f.offset, f.width]), [['options', 0x00, 7], ['endings', 0x07, 4], ['smsAgreeCount', 0x0B, 1]]);
  for (const f of [...ITEM_SAVE_FIELDS, ...OPTION_SAVE_FIELDS]) assert.match(f.cite, /@0x/);
});

/* ------------------------------------------------------------ round-trip ---- */

const bank = (width, salt) => Array.from({ length: width }, (_, i) => (i * 37 + salt * 11 + i * i) & 0xff);

function realisticState() {
  return {
    digitKey0: [3, 7, 1],
    analogKey0: [0, 9, 4, -1], // 0xff unset tail (contract.js answer store)
    mapId: 89,
    mapTitleIdx: 12,
    miniMapIdx: 5,
    heroChar: 2,
    teamIdx: 4,
    clearCount: 1,
    compPercent: 37,
    charBytes: bank(3, 1),
    keywordBytes: bank(42, 2),
    profileSwitchBytes: bank(23, 3),
    selectBytes: bank(11, 4),
    eventBytes: bank(51, 5),
    npcBytes: bank(251, 6),
    doorBytes: bank(63, 7),
    passCharBytes: bank(3, 8),
    situBytes: bank(5, 9),
    eachMapSituBytes: bank(7, 10),
    keywordAccessStatus: [0, 0, 0, 2],
    listUpCharBytes: bank(3, 12),
    showHero: 0x0281,
    timerRemainingMs: 0x11223344, // ~287 ms-mins of remaining chapter time
    playTimeMs: 345_678_900,
    rankTimeMs: 123_456_789,
    timerTickTime: -1,
    timerTickEvtNum: 44,
  };
}

test('encodeRunSave/decodeRunSave: byte-exact against the table + clean round-trip', () => {
  const s = realisticState();
  const b = encodeRunSave(s);
  assert.ok(b instanceof Uint8Array);
  assert.equal(b.length, RUN_SAVE_BYTES);
  // raw spot checks at the cited offsets
  assert.deepEqual([...b.slice(0x000, 0x003)], [3, 7, 1]);
  assert.deepEqual([...b.slice(0x003, 0x007)], [0, 9, 4, 0xff]); // -1 normalized to the native 0xff sentinel
  assert.equal(b[0x007], 89);
  assert.equal(b[0x008], 12);
  assert.equal(b[0x009], 5);
  assert.equal(b[0x00A], 2);
  assert.equal(b[0x00B], 4);
  assert.equal(b[0x00C], 1);
  assert.equal(b[0x00D], 37);
  assert.deepEqual([...b.slice(0x011, 0x011 + 42)], s.keywordBytes);
  assert.deepEqual([...b.slice(0x090, 0x090 + 251)], s.npcBytes);
  assert.deepEqual([...b.slice(0x18B, 0x18B + 63)], s.doorBytes);
  assert.deepEqual([...b.slice(0x1CA, 0x1CD)], s.passCharBytes);
  assert.deepEqual([...b.slice(0x1DD, 0x1E0)], s.listUpCharBytes);
  assert.deepEqual([...b.slice(0x1E0, 0x1E2)], [0x81, 0x02]); // u16 LE @0x41970
  assert.deepEqual([...b.slice(0x1E2, 0x1EA)], [0x44, 0x33, 0x22, 0x11, 0, 0, 0, 0]); // int64 LE @0x41980
  assert.equal(b[0x1FA], 0xff); // s8 -1 (strb @0x41a04)
  assert.equal(b[0x1FB], 44);   // strb @0x41a0c
  assert.equal(b[0x1FC], undefined);
  // round trip is a fixed point on bytes
  const d = decodeRunSave(b);
  assert.equal(d.timerTickTime, -1);
  assert.equal(d.showHero, 0x0281);
  assert.deepEqual(d.keywordAccessStatus, [0, 0, 0, 2]);
  assert.deepEqual(encodeRunSave(d), b);
  // banks come back full-width, so re-decoding the re-encode is stable
  assert.deepEqual(decodeRunSave(encodeRunSave(d)), d);
});

test('native write-side semantics: playtime clamp + clearCount===1 rank-time copy', () => {
  const s = { ...realisticState(), playTimeMs: 400_000_000, rankTimeMs: 7, clearCount: 1 };
  const b = encodeRunSave(s);
  const le = (off) => Number(b[off] | (b[off + 1] << 8) | (b[off + 2] << 16) | (b[off + 3] << 24));
  assert.equal(le(0x1EA), PLAYTIME_CLAMP_MS);          // @0x42ad0 clamp 359,999,000
  assert.equal(le(0x1F2), PLAYTIME_CLAMP_MS);           // @0x41a50 playTime copied into _lRankTime
  const d = decodeRunSave(b);
  assert.equal(d.playTimeMs, PLAYTIME_CLAMP_MS);
  assert.equal(d.rankTimeMs, PLAYTIME_CLAMP_MS);
  // clearCount !== 1 keeps the stored rank time
  const s2 = { ...s, clearCount: 0 };
  assert.equal(decodeRunSave(encodeRunSave(s2)).rankTimeMs, 7);
});

/* --------------------------------------------------------- applyLoad modes -- */

test('applyLoad(full=true) restores the ENTIRE record; full=false ONLY the 6 carry-over fields', () => {
  const record = encodeRunSave(realisticState());
  const live = {};
  for (const f of RUN_SAVE_FIELDS) {
    live[f.name] = f.kind === 'bytes' ? new Array(f.width).fill(0xa5) : f.kind === 'u8' ? 0x5a : 0x5a5a5a;
  }
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const untouched = applyLoad(clone(live), record, { full: false });
  const expected = decodeRunSave(record);
  for (const f of RUN_SAVE_FIELDS) {
    const changed = RESTART_CARRYOVER_FIELDS.includes(f.name);
    if (changed) {
      assert.deepEqual(untouched[f.name], expected[f.name], `restart must restore ${f.name} (@0x42798 body)`);
    } else {
      assert.deepEqual(untouched[f.name], live[f.name], `restart must NOT touch ${f.name}`);
    }
  }
  assert.deepEqual(
    [...RESTART_CARRYOVER_FIELDS],
    ['clearCount', 'compPercent', 'keywordBytes', 'profileSwitchBytes', 'listUpCharBytes', 'showHero'],
  );
  const restored = applyLoad(clone(live), record, { full: true });
  assert.deepEqual(Object.keys(restored).sort(), RUN_SAVE_FIELDS.map((f) => f.name).sort());
  // [round-2 item 7] The answer stores land in the LIVE convention: the
  // native .bss cell is the s8 0xFF "unset" (_iAnalogKey_0 @0x8d4bc
  // ff ff ff ff), which the port's live state (state2.js defaults,
  // minigames/contract.js "Unset = −1", LoadForMainMenu's install) spells -1
  // — a Continue used to install the raw byte 255 instead.
  const live8 = (f, v) => (f.allowMinusOne ? v.map((b) => (b === 0xff ? -1 : b)) : v);
  for (const f of RUN_SAVE_FIELDS) assert.deepEqual(restored[f.name], live8(f, expected[f.name]), `full restore must install ${f.name}`);
  assert.deepEqual(restored.analogKey0, [0, 9, 4, -1], 'the unset tail cell comes back as the live -1, never 255');
  // applyLoad into an empty state: full=false creates exactly the carry-over keys
  assert.deepEqual(Object.keys(applyLoad({}, record, { full: false })).sort(), [...RESTART_CARRYOVER_FIELDS].sort());
  assert.throws(() => applyLoad({}, record, {}), TypeError);
  assert.throws(() => applyLoad({}, record), TypeError);
});

/* ----------------------------------------------- checkpoint regression ----- */

test('regression: the eight fields the current JSON-clone checkpoint omits are table-pinned and survive the codec', () => {
  // The task groups them as eight: digit+analog lock arrays (2 names), timer
  // remaining (1), tick-alarm bytes (2), playtime (1), rank time (1),
  // compPercent (1), mapTitleIdx+miniMapIdx (2 names).
  assert.deepEqual(
    [...FIELDS_CURRENT_CHECKPOINT_OMITS],
    ['digitKey0', 'analogKey0', 'mapTitleIdx', 'miniMapIdx', 'compPercent',
      'timerRemainingMs', 'playTimeMs', 'rankTimeMs', 'timerTickTime', 'timerTickEvtNum'],
  );
  for (const name of FIELDS_CURRENT_CHECKPOINT_OMITS) {
    const f = RUN_SAVE_FIELD_BY_NAME[name];
    assert.ok(f, `${name} must stay in the 508-byte table — native persists it`);
    assert.match(f.cite, /@0x/);
    // distinctive per-field value survives encode -> decode -> applyLoad(full)
    const s = realisticState();
    if (name === 'digitKey0') s.digitKey0 = [9, 6, 1];
    if (name === 'analogKey0') s.analogKey0 = [1, 2, 3, 4];
    if (name === 'mapTitleIdx') s.mapTitleIdx = 0x77;
    if (name === 'miniMapIdx') s.miniMapIdx = 0x66;
    if (name === 'compPercent') s.compPercent = 0x55;
    if (name === 'timerRemainingMs') s.timerRemainingMs = 123_456_789;
    if (name === 'playTimeMs') s.playTimeMs = 234_567_890;
    if (name === 'rankTimeMs') s.rankTimeMs = 345_678_901;
    if (name === 'timerTickTime') s.timerTickTime = 12;
    if (name === 'timerTickEvtNum') s.timerTickEvtNum = 63;
    s.clearCount = 0; // keep rankTimeMs as-stored (clearCount===1 would copy playtime)
    const d = decodeRunSave(encodeRunSave(s));
    assert.deepEqual(d[name], s[name], `${name} must round-trip (offset 0x${f.offset.toString(16)})`);
    const state = applyLoad({}, encodeRunSave(s), { full: true });
    assert.deepEqual(state[name], s[name], `${name} must survive applyLoad(full)`);
  }
});

/* ---------------------------------------------------- "ia" / "sob" codecs --- */

test('item file "ia": 12 s16 slots + collSwitch, -1 empty tail, dense round-trip, 12-cap', () => {
  // [round-2 item 8] Live bag space IS native's zero-extended-u8 convention
  // (Item_insertItem @0x56eb4 `and r4,r4,#0xff` before the strh — vm-rop2
  // insertItemRoP2 stores the same u8): slot = type, high byte 0x00.
  const s = { itemSlots: [104, 3, 136, 44], collSwitch: 1 };
  const b = encodeItemSave(s);
  assert.equal(b.length, ITEM_SAVE_BYTES);
  assert.deepEqual([...b.slice(0, 2)], [104, 0]);
  assert.deepEqual([...b.slice(2, 4)], [3, 0]);
  assert.deepEqual([...b.slice(4, 6)], [0x88, 0x00]); // u8 136: 0x0088, NEVER 0xFF88
  assert.equal(b[5], 0x00, 'record high byte is 0x00 for EVERY item slot (native zero-extension)');
  for (let i = 8; i < 24; i += 2) assert.deepEqual([...b.slice(i, i + 2)], [0xff, 0xff]); // -1 marker
  assert.equal(b[0x18], 1);
  assert.deepEqual(decodeItemSave(b), s); // dense round-trip, u8 live space == record
  // Collection reward 130 SERIALISES as native 0x0082, and a native-written
  // 0x0082 DECODES as 130 (Item_setSaveData @0x57828 copies the record s16
  // verbatim into the u8-valued bag). A legacy (pre-round-2) s8 -126 still
  // folds to the same 0x0082 on the way out.
  const coll = encodeItemSave({ itemSlots: [130, 131, 132], collSwitch: 2 });
  assert.deepEqual([...coll.slice(0, 6)], [0x82, 0x00, 0x83, 0x00, 0x84, 0x00]);
  assert.deepEqual(decodeItemSave(coll), { itemSlots: [130, 131, 132], collSwitch: 2 });
  assert.deepEqual([...encodeItemSave({ itemSlots: [-126, -125, -124], collSwitch: 2 })], [...coll], 'legacy s8 folds & 0xff');
  // An EMPTY native bag is twelve 0xFFFF markers, NOT zero bytes (id 0 is a
  // legal item type), so the emptiness test goes through the encoder.
  assert.deepEqual(decodeItemSave(encodeItemSave({ itemSlots: [], collSwitch: 0 })), { itemSlots: [], collSwitch: 0 });
  assert.deepEqual([...encodeItemSave({ itemSlots: [] })].slice(0, 24), new Array(24).fill(0xff));
  assert.throws(() => encodeItemSave({ itemSlots: new Array(13).fill(1) }), RangeError);
  assert.throws(() => encodeItemSave({ itemSlots: [1, -1, 2] }), RangeError); // marker inside the dense list
  assert.throws(() => encodeItemSave({ itemSlots: [200] }), RangeError); // outside the 0..199 item domain (cmp #0xc7)
  assert.throws(() => encodeItemSave({ itemSlots: [-56] }), RangeError); // legacy s8 folding to 200
});

test('item "ia" 12-slot boundary: a FULL native bag serialises dense and comes back exact', () => {
  const full = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 136]; // last = native u8 136 (the live value since round 2)
  const b = encodeItemSave({ itemSlots: full, collSwitch: 0b111 });
  assert.equal(b.length, ITEM_SAVE_BYTES);
  for (let i = 0; i < 12; i += 1) assert.equal(b[i * 2 + 1], 0x00, `slot ${i} high byte (zero extension)`);
  assert.deepEqual([...b.slice(22, 24)], [136, 0]);
  assert.deepEqual(decodeItemSave(b), {
    itemSlots: full, collSwitch: 0b111,
  });
  assert.deepEqual(encodeItemSave(decodeItemSave(b)), b); // byte-exact both ways
  assert.throws(() => encodeItemSave({ itemSlots: new Array(13).fill(7) }), RangeError, '13th slot — Item_findBlankSlot @0x56e40 rejects index > 0xB');
});

test('item "ia" native-convention record with slots >= 128 decodes (the old s8-encoder rejected it)', () => {
  // A save written by native holding types 128..136 (the cond-11 operand span
  // goes to 136): each slot is 0x00TT. The old encoder REQUIRED s8 (|v| <= 127)
  // and threw on these; the codec must take them and re-emit them byte-exact.
  const native = new Uint8Array(ITEM_SAVE_BYTES);
  const types = [128, 130, 131, 132, 136, 199]; // ITEM_RECORD_MAX_TYPE boundary
  for (let i = 0; i < types.length; i += 1) {
    native[i * 2] = types[i];
    native[i * 2 + 1] = 0x00;
  }
  for (let i = types.length; i < 12; i += 1) { native[i * 2] = 0xff; native[i * 2 + 1] = 0xff; }
  native[0x18] = 7;
  assert.equal(ITEM_RECORD_MAX_TYPE, 199);
  const d = decodeItemSave(native);
  assert.deepEqual(d.itemSlots, [128, 130, 131, 132, 136, 199]); // live u8 space == the record (round-2 item 8)
  assert.deepEqual(d.collSwitch, 7);
  assert.deepEqual(encodeItemSave(d), native); // the record survives a full port round-trip
});

test('item "ia" FAILS CLOSED: non-native slot forms throw instead of yielding a quiet bag', () => {
  const mk = (words, coll = 0) => {
    const b = new Uint8Array(ITEM_SAVE_BYTES);
    words.forEach(([lo, hi], i) => { b[i * 2] = lo; b[i * 2 + 1] = hi; });
    b[0x18] = coll;
    return b;
  };
  assert.throws(() => decodeItemSave(mk([[0x82, 0xff]])), RangeError); // 0xFF82: the buggy s8-sign-extension form (and the only form native can never write)
  assert.throws(() => decodeItemSave(mk([[0x00, 0x80]])), RangeError); // 0x8000 — negative s16, not a type
  assert.throws(() => decodeItemSave(mk([[0xC8, 0x00]])), RangeError); // 200 > Item_insertItem-catalogue domain (guard cmp #0xc7)
  assert.throws(() => decodeItemSave(mk([[0xFF, 0x00]])), RangeError); // 255 > the 0..199 item domain
  assert.throws(() => decodeItemSave(mk([[0x00, 0x01]])), RangeError); // 0x0100 — an s16 no u8-masked insert can store
  assert.throws(() => decodeItemSave(new Uint8Array(ITEM_SAVE_BYTES - 1)), RangeError);
  assert.throws(() => decodeItemSave('nope'), TypeError);
  // applyItemLoad validates BEFORE touching the live state (fail closed).
  const live = { itemSlots: [1, 2], collSwitch: 0 };
  assert.throws(() => applyItemLoad(live, mk([[0x82, 0xff]]), { full: true }), RangeError);
  assert.deepEqual(live, { itemSlots: [1, 2], collSwitch: 0 }, 'a rejected record must leave the live bag untouched');
});

test('applyItemLoad(full=true): Continue = Item_setSaveData @0x57828 wholesale replace + collSwitch', () => {
  const saved = encodeItemSave({ itemSlots: [104, 26, 136], collSwitch: 3 }); // native 104,26,136
  const live = { itemSlots: [9, 9, 9], collSwitch: 0 };
  applyItemLoad(live, saved, { full: true });
  assert.deepEqual(live.itemSlots, [104, 26, 136]); // saved bag REPLACES the live bag (u8, round-2 item 8)
  assert.equal(live.collSwitch, 3); // _switchColl restored from byte 0x18
  // An empty saved bag continues EMPTY, not "whatever was live" (native strh loop covers all 12 slots).
  const empty = { itemSlots: [5], collSwitch: 9 };
  applyItemLoad(empty, encodeItemSave({ itemSlots: [], collSwitch: 0 }), { full: true });
  assert.deepEqual(empty.itemSlots, []);
  assert.equal(empty.collSwitch, 0);
  assert.throws(() => applyItemLoad({}, saved, {}), TypeError);
  assert.throws(() => applyItemLoad({}, saved), TypeError);
  assert.throws(() => applyItemLoad(null, saved, { full: true }), TypeError);
});

test('applyItemLoad(full=false): Restart = Item_removeAllExceptCollItem @0x57074 keeps EXACTLY {130,131,132}', () => {
  // The native keep-test is `(u16)(type - 0x82) <= 2` on the RAW slot short —
  // it keeps exactly types 130/131/132 (키워드/프로필/엔딩 열쇠) and drops
  // everything else. Restart does NOT restore the saved bag; it filters the
  // LIVE bag (GameData_initForRestart @0x4220c / LoadGame @0x42358) and still
  // carries _switchColl from byte 0x18 (@0x4236c).
  assert.deepEqual([COLL_ITEM_MIN, COLL_ITEM_MAX], [130, 132]);
  const savedRecord = encodeItemSave({ itemSlots: [104], collSwitch: 0b101 });
  const live = { itemSlots: [104, -126, 3, -125, 0, -124, 129, -123], collSwitch: 0 };
  //                             kept?  130✓      131✓       132✓  129✗  133✗ (u16 domain: 0xFF00-2 wraps)
  applyItemLoad(live, savedRecord, { full: false });
  assert.deepEqual(live.itemSlots, [-126, -125, -124], 'restart keeps EXACTLY keyword/profile/ending keys in native ORDER, drops the rest');
  assert.equal(live.collSwitch, 0b101, '_switchColl carries over');
  assert.ok(!live.itemSlots.includes(104) && !live.itemSlots.includes(3), 'ordinary items are dropped — the saved bag is NOT restored');
  // [round-2 item 8] The live bag's own u8 values (what native RAM holds).
  const liveU8 = { itemSlots: [104, 130, 3, 131, 0, 132, 129, 133], collSwitch: 0 };
  applyItemLoad(liveU8, savedRecord, { full: false });
  assert.deepEqual(liveU8.itemSlots, [130, 131, 132], 'u8 bag: the same exact keep set');
  // The full bag never leaks into a restart even when the saved record is rich.
  const bare = { itemSlots: [7], collSwitch: 0 };
  applyItemLoad(bare, encodeItemSave({ itemSlots: [104, 26], collSwitch: 0 }), { full: false });
  assert.deepEqual(bare.itemSlots, []);
  // A bag with nothing collectible empties out; a missing/!array live bag is safe.
  const none = { itemSlots: [1, 2, 3], collSwitch: 4 };
  applyItemLoad(none, encodeItemSave({ itemSlots: [], collSwitch: 4 }), { full: false });
  assert.deepEqual(none.itemSlots, []);
  const fresh = { collSwitch: 0 };
  applyItemLoad(fresh, encodeItemSave({ itemSlots: [-126], collSwitch: 1 }), { full: false });
  assert.deepEqual(fresh.itemSlots, [], 'no live bag => still no live bag (nothing is imported from the record)');
});

test('option file "sob": 7 options + 4-byte endings + sms byte; RoP1-shaped profile rejected', () => {
  const p = { options: [3, 1, 1, 4, 0, 1, 0], endings: [0b11111111, 0b11111111, 0b11111111, 0b0011], smsAgreeCount: 2 };
  const b = encodeOptionSave(p);
  assert.equal(b.length, OPTION_SAVE_BYTES);
  assert.deepEqual([...b.slice(0, 7)], p.options);
  assert.deepEqual([...b.slice(7, 11)], p.endings);
  assert.equal(b[11], 2);
  assert.deepEqual(decodeOptionSave(b), { options: p.options, endings: p.endings, smsAgreeCount: 2 });
  assert.throws(() => encodeOptionSave({ options: [1, 2, 3, 4, 5], endings: [0, 0, 0, 0] }), RangeError); // today's 5-option profile.js shape
  assert.throws(() => encodeOptionSave({ options: p.options, endings: [0, 0, 0] }), RangeError); // RoP1 3-byte bank
  const d = defaultOptionSave();
  assert.deepEqual(d.options, [3, 1, 1, 4, 0, 1, 0]);
  assert.deepEqual(defaultOptionSave(true).options, [1, 1, 1, 4, 0, 1, 0]);
  assert.deepEqual(decodeOptionSave(encodeOptionSave(d)), d);
});

/* ------------------------------------------------- do-not-persist list ----- */

test('RUN_SAVE_NOT_PERSISTED: names every over-covered container, disjoint from the record, each cited', () => {
  const listed = RUN_SAVE_NOT_PERSISTED.map((e) => e.field);
  assert.equal(new Set(listed).size, listed.length);
  const persisted = new Set(RUN_SAVE_FIELDS.map((f) => f.name));
  for (const e of RUN_SAVE_NOT_PERSISTED) {
    assert.ok(!persisted.has(e.field), `${e.field} is persisted — it must not appear in the rebuild list`);
    assert.match(e.cite, /@0x|not in|record/, `${e.field} needs the evidence cite`);
    assert.ok(['entry-chunk', 'loader', 'host', 'transient', 'not-in-format'].includes(e.rebuild), e.field);
  }
  for (const f of ['doors', 'zones', 'edgeMap', 'cursor', 'objShow', 'objPos', 'spriteMotions',
    'blind', 'cover', 'flash', 'shake', 'screenAlpha', 'focus', 'titleCounter', 'flashlight',
    'mapInverted', 'bgInvertCount', 'bgImageId', 'npcSwitches']) {
    assert.ok(listed.includes(f), `${f} must be listed as rebuilt-from-entry-chunk, never restored`);
  }
});

/* ------------------------------------------------------- fail-closed I/O --- */

test('decode rejects malformed records; banks are range-checked on encode', () => {
  assert.throws(() => decodeRunSave(new Uint8Array(507)), RangeError);
  assert.throws(() => decodeRunSave(new Uint8Array(509)), RangeError);
  assert.throws(() => decodeRunSave('nope'), TypeError);
  assert.throws(() => decodeRunSave([256, ...new Array(507).fill(0)]), RangeError);
  assert.throws(() => encodeRunSave({ eventBytes: new Array(52).fill(0) }), RangeError); // wider than record+0x5d
  assert.throws(() => encodeRunSave({ heroChar: 300 }), RangeError);
  assert.throws(() => encodeRunSave({ timerRemainingMs: 1.5 }), TypeError);
  // omitted scalars/banks memset to 0 exactly like the native memset(r5,0,0x1fc)
  assert.deepEqual(encodeRunSave({}), new Uint8Array(RUN_SAVE_BYTES));
});
