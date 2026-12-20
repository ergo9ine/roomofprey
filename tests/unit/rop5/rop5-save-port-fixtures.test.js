// @ts-check
/**
 * Verification suite for Pack 5 sanctioned storage-port save fixtures
 * (`tests/fixtures/rop5-saves/`).
 *
 * Proves every JSON fixture round-trips cleanly through the real production
 * `save.js`, `net.js`, `vm.js`, `tables.js`, `script.js`, and `field.js`
 * codecs/models with zero malformed keys, zero host paths, zero legacy-zero
 * records, and exact decoded counts matching the native parity goldens.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  ROP5_SAVE_ALLOWED_KEY_RE,
  ROP5_SAVE_FIXTURE_MANIFEST,
  ROP5_SAVE_FIXTURE_NAMES,
  ROP5_SCENARIO_SAVE_MAP,
  installRoP5SaveFixture,
  listRoP5SaveFixtures,
  readRoP5SaveFixture,
} from '../../fixtures/rop5-saves/index.mjs';
import {
  isLegacyRoP5EandD,
  readRoP5Dg,
  readRoP5Save,
  readRoP5SfA,
  rop5ListSavedChapters,
  rop5SfASlot,
} from '../../../src/packs/rop5/core/save.js';
import {
  createRoP5ServerData,
  loadRoP5HostProfile,
} from '../../../src/packs/rop5/core/net.js';
import {
  createRoP5GameSwitch,
  createRoP5Item,
} from '../../../src/packs/rop5/core/vm.js';
import { getRoP5Text, parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import { parseRoP5Script, parseRoP5ScriptFile } from '../../../src/packs/rop5/core/script.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import {
  createRoP5FieldView,
  createRoP5MapEdgeTable,
  parseRoP5SlmIndex,
} from '../../../src/packs/rop5/render/field.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const FIXTURES_DIR = path.join(ROOT, 'tests', 'fixtures', 'rop5-saves');

const tables = parseRoP5Tables(
  new Uint8Array(fs.readFileSync(path.join(ROOT, 'public/assets5/blobs/xlsx.png/container.bin'))),
);
const sh3 = tables.sheets.SET_03;
const dv3 = new DataView(sh3.rows.buffer, sh3.rows.byteOffset, sh3.rows.byteLength);
/** @param {number} id */
const itemImgSetOf = (id) => dv3.getInt16(id * sh3.stride + 0x10, true);

const COLL_SHEETS_DEF = Object.freeze([
  Object.freeze({ kind: 0, sheet: 'SET_17', stride: 16, chapter: 0x0c }),
  Object.freeze({ kind: 1, sheet: 'SET_16', stride: 28, chapter: 0x18 }),
  Object.freeze({ kind: 2, sheet: 'SET_19', stride: 20, chapter: 0x10 }),
  Object.freeze({ kind: 3, sheet: 'SET_18', stride: 20, chapter: 0x12 }),
]);

const collSheets = (() => {
  /** @type {Map<number, { def: typeof COLL_SHEETS_DEF[number], sh: any, dv: DataView }>} */
  const byKind = new Map();
  for (const def of COLL_SHEETS_DEF) {
    const sh = tables.sheets[def.sheet];
    byKind.set(def.kind, {
      def,
      sh,
      dv: new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength),
    });
  }
  return {
    /** @param {number} kind */
    count: (kind) => byKind.get(kind)?.sh.count ?? 0,
    /** @param {number} kind @param {number} idx */
    cate: (kind, idx) => {
      const r = byKind.get(kind);
      return r ? r.dv.getUint8(idx * r.def.stride) : 0;
    },
    /** @param {number} kind @param {number} idx */
    chapter: (kind, idx) => {
      const r = byKind.get(kind);
      return r ? r.dv.getInt8(idx * r.def.stride + r.def.chapter) : -1;
    },
  };
})();

const slmIdx = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public/assets5/blobs/slm.png/0.bin')));
const { count: slmCount } = parseRoP5SlmIndex(slmIdx);
/** @type {Uint8Array[]} */
const slmRecs = [];
for (let s = 0; s < slmCount; s += 1) {
  slmRecs.push(new Uint8Array(fs.readFileSync(path.join(ROOT, `public/assets5/blobs/slm.png/1_${s}.bin`))));
}
const mapEdge = createRoP5MapEdgeTable({ index: slmIdx, readRecord: (s) => slmRecs[s] });

const scriptFile = parseRoP5ScriptFile(
  new Uint8Array(fs.readFileSync(path.join(ROOT, 'public/assets5/blobs/script000.png/container.bin'))),
  { decompress: (p) => decompressLzmaAlone(p) },
);
/** @type {Map<number, any>} */
const scriptBlocksById = new Map();
for (const chunk of scriptFile.chunks) {
  if (chunk.index === 0) continue;
  const parsed = parseRoP5Script(chunk.stream, /** @type {any} */ ({
    bank: chunk.hdrA - 8,
    count: chunk.hdrB,
    chunkIndex: chunk.index,
  }));
  for (const b of parsed.blocks) scriptBlocksById.set(b.id, b);
}

/** @returns {{ map: Map<string, string>, getItem: (k: string) => string | null, setItem: (k: string, v: string) => boolean, keys: () => string[], length: number, key: (i: number) => string | null }} */
function createMemoryStorage() {
  /** @type {Map<string, string>} */
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(String(k)) ? (map.get(String(k)) ?? null) : null),
    setItem: (k, v) => {
      map.set(String(k), String(v));
      return true;
    },
    keys: () => [...map.keys()],
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
  };
}

/** @param {any} storage */
function hydrateGameSwitchFromStorage(storage) {
  const gs = createRoP5GameSwitch({ collSheets });
  gs.initSaveKGameData();
  gs.initSaveDGameData();
  const sfa = readRoP5SfA(storage);
  assert.equal(sfa.refusal, null, `SfA parse refusal: ${sfa.refusal}`);
  const k = sfa.bytes ? rop5SfASlot(sfa.bytes, 3) : null;
  if (k) {
    assert.equal(gs.restoreExtraMenuLockByte(k.k0), null);
    assert.equal(gs.restoreExtraNewReadKSpan(k.k1), null);
    assert.equal(gs.restoreProfileNewReadKSpan(k.k2), null);
    assert.equal(gs.restoreCollKSpans(k), null);
    assert.equal(gs.restoreSelectBefKSpan(k.k10), null);
  }
  const hostProfile = loadRoP5HostProfile(storage);
  assert.equal(hostProfile.refusal, null, `hostProfile refusal: ${hostProfile.refusal}`);
  for (let kind = 0; kind < 4; kind += 1) {
    for (const idx of hostProfile.data.collection[kind]) {
      gs.setCollSwitchServerToClient(kind, idx, 1);
    }
    for (const idx of hostProfile.data.extra[kind]) {
      gs.setExtraSwitchServerToClient(kind, idx, 1);
    }
  }
  const chapters = rop5ListSavedChapters(storage, 'dg');
  let dgEd = null;
  if (chapters.length > 0) {
    const dg = readRoP5Dg(storage, chapters[0]);
    assert.equal(dg.refusal, null, `dg.${chapters[0]} refusal: ${dg.refusal}`);
    assert.ok(dg.rec, `dg.${chapters[0]} record present`);
    dgEd = dg.rec.ed;
    assert.equal(isLegacyRoP5EandD(dgEd), false, 'dg payload must not be legacy all-zero');
    const s16 = (/** @type {number} */ v) => (v << 16) >> 16;
    gs.setMainCharacter(dgEd.mainChar & 0xff);
    assert.equal(gs.restoreGoalScalars([dgEd.u16_016, dgEd.u16_018, dgEd.u16_020, dgEd.u16_022].map(s16)), null);
    assert.equal(gs.restoreMapBackBytes(dgEd.m10), null);
    assert.equal(gs.restoreSelectCurDSpan(dgEd.m4), null);
    assert.equal(gs.restoreEvents(dgEd.m2), null);
    assert.equal(gs.restorePassCharBytes(dgEd.m1), null);
    assert.equal(gs.restoreGoalStateBytes(dgEd.m3), null);
  }
  return { gs, hostProfile, serverData: createRoP5ServerData(hostProfile), sfa, dgEd, chapters };
}

test('rop5 save fixtures: directory matches manifest 1:1 with zero host paths and only sanctioned keys', () => {
  const onDisk = fs.readdirSync(FIXTURES_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -5))
    .sort();
  const inManifest = [...ROP5_SAVE_FIXTURE_NAMES].sort();
  assert.deepEqual(onDisk, inManifest, 'fixture JSON files on disk must match ROP5_SAVE_FIXTURE_NAMES 1:1');
  assert.equal(listRoP5SaveFixtures().length, 19);

  const hostPathRe = /(?:[A-Za-z]:\\|[A-Za-z]:\/|\/Users\/|\/home\/|\\\\[A-Za-z0-9_.-]+\\)/;
  for (const entry of ROP5_SAVE_FIXTURE_MANIFEST) {
    const rawText = fs.readFileSync(path.join(FIXTURES_DIR, `${entry.name}.json`), 'utf8');
    assert.equal(hostPathRe.test(rawText), false, `${entry.name}.json must contain zero host paths`);
    const data = readRoP5SaveFixture(entry.name);
    assert.deepEqual(Object.keys(data).sort(), [...entry.keys].sort(), `${entry.name} key list`);
    for (const [k, v] of Object.entries(data)) {
      assert.match(k, ROP5_SAVE_ALLOWED_KEY_RE, `${entry.name}: key '${k}' must be sanctioned`);
      assert.doesNotThrow(() => JSON.parse(v), `${entry.name}: value for '${k}' must be valid JSON`);
    }
  }
});

test('rop5 save fixtures: every fixture round-trips cleanly through save.js, net.js, vm.js, and mapEdge', () => {
  for (const entry of ROP5_SAVE_FIXTURE_MANIFEST) {
    const storage = createMemoryStorage();
    const installed = installRoP5SaveFixture(storage, entry.name);
    assert.deepEqual(installed, [...entry.keys].sort());

    const chapters = rop5ListSavedChapters(storage, 'dg');
    const rd = readRoP5Save(storage, chapters);
    assert.equal(rd.state.agree, 2, `${entry.name}: agree version round-trip`);

    const { dgEd } = hydrateGameSwitchFromStorage(storage);

    if (dgEd) {
      const item = createRoP5Item({ imgSetOf: itemImgSetOf });
      item.initValue();
      assert.equal(
        dgEd.item.every((/** @type {number[]} */ p) => p[0] === 0 && p[1] === 0),
        false,
        `${entry.name}: ed.item must never be legacy all-zero`,
      );
      assert.equal(item.loadItem(dgEd.item), null, `${entry.name}: ed.item loads cleanly`);
    }

    const posRaw = storage.getItem('roomofprey5.pos');
    if (entry.kind === 'dosave-dg-pos') {
      assert.ok(posRaw, `${entry.name}: dosave-dg-pos must carry roomofprey5.pos`);
      assert.ok(dgEd, `${entry.name}: dosave-dg-pos must carry companion roomofprey5.dg.0`);
      const pos = JSON.parse(posRaw);
      assert.equal(pos.format, 'roomofprey5.looppos/1');
      assert.equal(pos.chapter, 0);
      assert.equal(pos.scvars.length, 32);
      assert.ok(scriptBlocksById.has(pos.block), `${entry.name}: pos.block ${pos.block} exists in script000`);
      const band = mapEdge.bandOfSlot(dgEd.state_0x14);
      let nextBand = null;
      try { nextBand = mapEdge.bandOfSlot(dgEd.state_0x14 + 1); } catch { nextBand = null; }
      assert.equal(mapEdge.bandOfBlock(pos.block), band, `${entry.name}: pos.block belongs to SLM slot ${dgEd.state_0x14}`);
      assert.ok(pos.block >= band && (!Number.isInteger(nextBand) || pos.block < nextBand),
        `${entry.name}: pos.block ${pos.block} must satisfy rop5PosWinsOverBand for [${band}, ${nextBand})`);
    } else {
      assert.equal(posRaw, null, `${entry.name} (${entry.kind}) must NOT carry roomofprey5.pos`);
    }
  }
});

test('rop5 save fixtures: profile_seeded matches Extra 8/254 (3%, 4 unread) and Collection 173/544 (31%, 4 unread)', () => {
  const storage = createMemoryStorage();
  installRoP5SaveFixture(storage, 'profile_seeded');
  const { gs, sfa } = hydrateGameSwitchFromStorage(storage);

  // OptData defaults (matches extra_sound_52 initOptionData bg=40)
  const opt = rop5SfASlot(sfa.bytes, 0);
  assert.deepEqual(opt, { vib: 1, bg: 40, eff: 60, voice: 100 });

  // Extra counts: 2/55 endings, 2/47 achievements, 2/113 artwork, 2/39 sound = 8/254 = 3%
  const extraSheets = ['SET_12', 'SET_10', 'SET_13', 'SET_11'];
  let extraUnlocked = 0;
  let extraTotal = 0;
  let extraUnreadCats = 0;
  for (let cat = 0; cat < 4; cat += 1) {
    const count = tables.sheets[extraSheets[cat]].count;
    extraTotal += count;
    let catUnlocked = 0;
    let catUnread = 0;
    for (let i = 0; i < count; i += 1) {
      const cell = gs.getSwitchExtra(cat, i);
      if (cell > 0) catUnlocked += 1;
      if (cell === 1) catUnread += 1;
    }
    assert.equal(catUnlocked, 2, `extra cat ${cat} unlocked`);
    assert.equal(catUnread, 2, `extra cat ${cat} unread`);
    if (catUnread > 0) extraUnreadCats += 1;
    extraUnlocked += catUnlocked;
  }
  assert.equal(extraUnlocked, 8);
  assert.equal(extraTotal, 254);
  assert.equal(Math.trunc((extraUnlocked * 100) / extraTotal), 3);
  assert.equal(extraUnreadCats, 4, '4 SET_30 unread badges on Extra Form 48');

  // Collection counts: non-dummy 173/544 = 31%, char 0 = 12/15 notes, 4 unread rail badges
  let collNonDummyUnlocked = 0;
  let collNonDummyTotal = 0;
  let collUnreadCats = 0;
  for (let kind = 0; kind < 4; kind += 1) {
    const def = COLL_SHEETS_DEF[kind];
    const sh = tables.sheets[def.sheet];
    const dv = new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength);
    let kindUnread = 0;
    for (let i = 0; i < sh.count; i += 1) {
      const isDummy = (kind === 2 && dv.getInt16(i * sh.stride + 2, true) < 0)
        || (kind === 3 && dv.getInt16(i * sh.stride + 0, true) < 0);
      const cell = gs.getSwitchCollData(kind, i);
      if (!isDummy) {
        collNonDummyTotal += 1;
        if (cell > 0) collNonDummyUnlocked += 1;
        if (cell === 1) kindUnread += 1;
      }
    }
    if (kindUnread > 0) collUnreadCats += 1;
  }
  assert.equal(collNonDummyUnlocked, 173);
  assert.equal(collNonDummyTotal, 544);
  assert.equal(Math.trunc((collNonDummyUnlocked * 100) / collNonDummyTotal), 31);
  assert.equal(collUnreadCats, 4, '4 SET_30 unread rail badges on Collection Forms 55..58');

  // Char 0 (양시백) owns SET_17 rows 0..14 -> 12/15 unlocked
  let char0Unlocked = 0;
  for (let i = 0; i < 15; i += 1) if (gs.getSwitchCollData(0, i) > 0) char0Unlocked += 1;
  assert.equal(char0Unlocked, 12);
});

test('rop5 save fixtures: routemap_keys99plus matches EP.1 57%, currencies, badges 64/186, no dg.0', () => {
  const storage = createMemoryStorage();
  installRoP5SaveFixture(storage, 'routemap_keys99plus');
  assert.deepEqual(rop5ListSavedChapters(storage, 'dg'), [], 'must not include dg.0 (no Continue badge on Form 43)');

  const { gs, serverData, sfa } = hydrateGameSwitchFromStorage(storage);
  assert.equal(serverData.total(4), 9, 'film=9');
  assert.equal(serverData.total(2), 105, 'token=105');
  assert.equal(serverData.total(5), 105, 'cash=105');
  assert.equal(serverData.total(1), 109, 'watch=109');
  assert.equal(serverData.total(0), 109, 'intuition=109');

  const dc = rop5SfASlot(sfa.bytes, 2);
  assert.equal(dc.chapter, 0);

  // EP.1 (chapter 0) completion: 15/26 = 57%
  let ep0Gained = 0;
  let ep0Total = 0;
  for (let kind = 0; kind < 4; kind += 1) {
    const count = collSheets.count(kind);
    for (let i = 0; i < count; i += 1) {
      if (collSheets.chapter(kind, i) !== 0) continue;
      ep0Total += 1;
      if (gs.getSwitchCollData(kind, i) > 0) ep0Gained += 1;
    }
  }
  assert.equal(ep0Gained, 15);
  assert.equal(ep0Total, 26);
  assert.equal(Math.trunc((ep0Gained * 100) / ep0Total), 57);

  // Corner badges: 64 extra unread, 186 collection unread (192 minus 6 SET_18 dummies)
  const extraSheets = ['SET_12', 'SET_10', 'SET_13', 'SET_11'];
  let extraBadge = 0;
  for (let cat = 0; cat < 4; cat += 1) {
    const count = tables.sheets[extraSheets[cat]].count;
    for (let i = 0; i < count; i += 1) if (gs.getSwitchExtra(cat, i) === 1) extraBadge += 1;
  }
  assert.equal(extraBadge, 64);

  const sh18 = tables.sheets.SET_18;
  const dv18 = new DataView(sh18.rows.buffer, sh18.rows.byteOffset, sh18.rows.byteLength);
  let collBadge = 0;
  for (let kind = 0; kind < 4; kind += 1) {
    const count = collSheets.count(kind);
    for (let i = 0; i < count; i += 1) {
      if (kind === 3 && dv18.getInt16(i * sh18.stride, true) < 0) continue;
      if (gs.getSwitchCollData(kind, i) === 1) collBadge += 1;
    }
  }
  assert.equal(collBadge, 186);

  // profileNewRead bits 0..7 = 1, 8..41 = 0
  for (let i = 0; i < 42; i += 1) {
    assert.equal(gs.getSwitchProfileNewRead(i), i < 8 ? 1 : 0, `profileNewRead[${i}]`);
  }
});

test('rop5 save fixtures: options_vib_off decodes vib=0, bg=0, eff=0, voice=0', () => {
  const storage = createMemoryStorage();
  installRoP5SaveFixture(storage, 'options_vib_off');
  const sfa = readRoP5SfA(storage);
  assert.equal(sfa.refusal, null);
  assert.deepEqual(rop5SfASlot(sfa.bytes, 0), { vib: 0, bg: 0, eff: 0, voice: 0 });
});

test('rop5 save fixtures: all 15 pure native dg.0 checkpoints decode clean maps, switches, opcodes, and zero pos keys', () => {
  const pureNative = ROP5_SAVE_FIXTURE_MANIFEST.filter((e) => e.kind === 'native-dg');
  assert.equal(pureNative.length, 15, '15 pure native dg.0 checkpoints');
  for (const entry of pureNative) {
    assert.ok(!entry.keys.includes('roomofprey5.pos'), `${entry.name} must not depend on roomofprey5.pos`);
  }

  // checkpoint_ep1_map0_field
  {
    const storage = createMemoryStorage();
    installRoP5SaveFixture(storage, 'checkpoint_ep1_map0_field');
    const { gs, serverData, dgEd } = hydrateGameSwitchFromStorage(storage);
    assert.equal(dgEd.state_0x14, 0);
    assert.equal(dgEd.state_loadNextMap, -1);
    assert.equal(dgEd.state_defScriptOffset, -1);
    assert.equal(gs.getSwitchEvent(1), 1, 'switch[1]=1 routes Block 2000 -> Block 2003');
    assert.deepEqual([...gs.goalScalars()], [0, 0, 0, 0]);
    const sh8 = tables.sheets.SET_08;
    const off0 = new DataView(sh8.rows.buffer, sh8.rows.byteOffset, sh8.rows.byteLength).getUint32(0, true);
    assert.equal(getRoP5Text(tables, 'pool', off0), '공사현장에서 나가라');
    assert.equal(gs.getPassCharIndex(0), 0);
    assert.equal(gs.getPassCharIndex(1), 1);
    assert.equal(gs.checkCntExistPassChar(), 2);
    assert.equal(serverData.total(0), 109, 'intuition=109');
    const item = createRoP5Item({ imgSetOf: itemImgSetOf });
    item.initValue();
    assert.equal(item.loadItem(dgEd.item), null);
    assert.deepEqual(item.snapshot().slots.slice(0, 3), [1, 2, -1]);
  }

  // checkpoint_ep1_map0_cutscene
  {
    const storage = createMemoryStorage();
    installRoP5SaveFixture(storage, 'checkpoint_ep1_map0_cutscene');
    const { gs, dgEd } = hydrateGameSwitchFromStorage(storage);
    assert.equal(dgEd.state_0x14, 0);
    assert.equal(gs.getSwitchEvent(0), 0);
    assert.equal(gs.getSwitchEvent(1), 0, 'switch[1]=0 routes Block 2000 -> Block 2002');
  }

  // checkpoint_map27_minigames (6 working Map 27 triggers: Dial/Roll/Jigsaw/Montage/LockPick/Scratch)
  {
    const storage = createMemoryStorage();
    installRoP5SaveFixture(storage, 'checkpoint_map27_minigames');
    const { dgEd } = hydrateGameSwitchFromStorage(storage);
    assert.equal(dgEd.state_0x14, 27);
    assert.equal(mapEdge.bandOfSlot(27), 27000);
    const fv27 = createRoP5FieldView(slmRecs[27], { viewW: 960, viewH: 640 });
    const triggerEvents = new Set(fv27.objects.filter((o) => o.kind === 'trigger').map((o) => o.event));
    for (const ev of [20, 30, 50, 60, 70, 80]) {
      assert.ok(triggerEvents.has(ev), `SLM 27 working minigame trigger event ${ev} present`);
    }
  }

  // checkpoint_keypad_41 (SLM 81 sprite uid=3 ev=30 -> Block 81034 op243("4157"))
  {
    const storage = createMemoryStorage();
    installRoP5SaveFixture(storage, 'checkpoint_keypad_41');
    const { gs, dgEd } = hydrateGameSwitchFromStorage(storage);
    assert.equal(dgEd.state_0x14, 81);
    assert.equal(mapEdge.bandOfSlot(81), 81000);
    assert.equal(gs.getSwitchEvent(1136), 1);
    assert.equal(gs.getSwitchEvent(1133), 1);
    const fv81 = createRoP5FieldView(slmRecs[81], { viewW: 960, viewH: 640 });
    assert.ok(fv81.objects.some((o) => o.uid === 3 && o.event === 30), 'SLM 81 keypad hotspot uid=3 ev=30 present');
    const blk = scriptBlocksById.get(81034);
    const op243 = blk.commands.find((/** @type {any} */ c) => c.op === 243);
    assert.ok(op243 && op243.args.argv[0].text === '4157' && !op243.args.argv[0].textError);
  }

  // Remaining 11 pure native dg.0 deep-gameplay checkpoints (verified target maps, switches, & opcodes)
  /** @type {Array<[string, number, number[], number, number]>} */
  const nativeTargets = [
    ['checkpoint_qte_tab', 0, [0], 2271, 146],
    ['checkpoint_select2', 18, [0], 18003, 105],
    ['checkpoint_select3', 102, [0], 102003, 105],
    ['checkpoint_inquiry', 17, [0], 17350, 150],
    ['checkpoint_insight', 22, [316, 324, 329, 342], 22360, 163],
    ['checkpoint_subs', 104, [1712], 104382, 158],
    ['checkpoint_worldmap', 102, [0, 572, 573, 574], 102003, 77],
    ['checkpoint_popup_item_28', 26, [], 26002, 113],
    ['checkpoint_popup_info_29', 80, [], 80011, 109],
    ['checkpoint_talk_b_and_fire', 33, [], 33002, 187],
    ['checkpoint_talk_na', 173, [0], 173007, 63],
  ];
  for (const [name, map, switches, blockId, op] of nativeTargets) {
    const storage = createMemoryStorage();
    installRoP5SaveFixture(storage, name);
    assert.equal(storage.getItem('roomofprey5.pos'), null, `${name}: pure native dg.0 has no pos`);
    const { gs, dgEd } = hydrateGameSwitchFromStorage(storage);
    assert.equal(dgEd.state_0x14, map, `${name}: map`);
    for (const sw of switches) {
      assert.equal(gs.getSwitchEvent(sw), 1, `${name}: switch[${sw}]=1`);
    }
    const blk = scriptBlocksById.get(blockId);
    assert.ok(blk.commands.some((/** @type {any} */ c) => c.op === op), `${name}: block ${blockId} executes op ${op}`);
  }

  // Specific lane pins: insight candles=3, subs SET_25[2] clue (set=1329, 5/5), talk_b printType=1
  const insightSt = createMemoryStorage();
  installRoP5SaveFixture(insightSt, 'checkpoint_insight');
  assert.equal(readRoP5Dg(insightSt, 0).rec.ed.u8_077, 3);

  const subsSt = createMemoryStorage();
  installRoP5SaveFixture(subsSt, 'checkpoint_subs');
  const subsEd = readRoP5Dg(subsSt, 0).rec.ed;
  assert.equal(subsEd.u8_206, 1);
  assert.equal(subsEd.u8_208, 5);
  assert.equal(subsEd.u8_209, 5);
  assert.equal(subsEd.u16_210, 1329);
  assert.deepEqual(subsEd.u8_214_5, [1, 1, 1, 1, 1]);

  const talkBSt = createMemoryStorage();
  installRoP5SaveFixture(talkBSt, 'checkpoint_talk_b_and_fire');
  assert.equal(readRoP5Dg(talkBSt, 0).rec.ed.ingameEvt[0], 1);
});

test('rop5 save fixtures: dosave-dg-pos checkpoint (checkpoint_staffroll_72) targets op196 StartStaff', () => {
  const storage = createMemoryStorage();
  installRoP5SaveFixture(storage, 'checkpoint_staffroll_72');
  const { dgEd } = hydrateGameSwitchFromStorage(storage);
  const pos = JSON.parse(storage.getItem('roomofprey5.pos') ?? 'null');
  assert.equal(dgEd.state_0x14, 72);
  assert.equal(pos.block, 72007);
  const blk = scriptBlocksById.get(72007);
  assert.ok(blk.commands.some((/** @type {any} */ c) => c.op === 196), 'block 72007 executes op 196 StartStaff');
});

test('rop5 save fixtures: scenario coverage map accounts for all 61 parity scenarios and rejects bad inputs', () => {
  const staticFiles = fs.readdirSync(path.join(ROOT, 'tests/fixtures/rop5-parity-ui'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -5));
  const eventFiles = fs.readdirSync(path.join(ROOT, 'tests/fixtures/rop5-parity-ui-events'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -5));
  const allGoldens = [...staticFiles, ...eventFiles].sort();
  assert.equal(allGoldens.length, 61);
  assert.deepEqual(Object.keys(ROP5_SCENARIO_SAVE_MAP).sort(), allGoldens);

  const known = new Set(ROP5_SAVE_FIXTURE_NAMES);
  for (const [scenario, spec] of Object.entries(ROP5_SCENARIO_SAVE_MAP)) {
    if (spec.fixture !== null) {
      assert.ok(known.has(spec.fixture), `${scenario} fixture '${spec.fixture}' exists`);
    }
    if (spec.secondaryFixture !== undefined) {
      assert.ok(known.has(spec.secondaryFixture), `${scenario} secondaryFixture '${spec.secondaryFixture}' exists`);
    }
  }

  // Negative contract checks
  assert.throws(() => readRoP5SaveFixture('nonexistent_fixture'), /unknown fixture/);
  assert.throws(() => installRoP5SaveFixture(/** @type {any} */ (null), 'profile_seeded'), /setItem/);
});
