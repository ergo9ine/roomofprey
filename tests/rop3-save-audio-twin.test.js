/** Pack-3 twins of the pack-2/4 save+audio claims (WAVE twin job, owns this file only).
 *
 *  Every test below asserts something TRUE about pack 3 that packs 2 and 4
 *  already assert about themselves, but pack 3 had no equivalent assertion
 *  for. All Green by design: each pins committed behaviour (ids, opcode
 *  numbers, byte lengths, hashes, counts). No browser, no images.
 *
 *  Twins and their oracles:
 *   1. run-envelope shape        <- rop4-save-host "keys and formats" +
 *      rop2-save-inventory envelope halves ("at"/"ia" hex lengths)
 *   2. profile envelope + default<- rop4-save-host fresh-profile row +
 *      rop2-saves-profile defaults (RoP1 shape rejected there; native o_g
 *      11 B excluded here by browser-local policy, saves.js:191-195)
 *   3. hasRunSave triple gate    <- rop2-save-inventory "title probe refuses
 *      a bag-less envelope"
 *   4. published load strings    <- rop2-save-inventory 'full:508B' pin
 *   5. audio corpus tallies      <- rop2-audio corpus walk (475/1579/63) +
 *      rop4-audio 1462/4966 operand census; op28 count (26) is new anywhere
 *   6. scene-music histogram     <- rop2-audio 156-scene histogram pin
 *   7. sync-BGM / settle-blocked <- rop2-audiored adapter race pin
 *   8. title-BGM case registered <- rop2-audiored case-registry pin
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  RECORD_NAMES,
  PROFILE_SAVE_BYTES, RUN_SAVE_BYTES, ITEM_SAVE_BYTES,
  PROFILE_SAVE_FIELDS, RUN_SAVE_FIELDS,
  encodeProfileSave, encodeRunSave, encodeItemSave, incSaveCntRoP3,
} from '../src/game/rop3/saves3.js';
import { createRoP3SavesAdapter } from '../src/ui/rop3/saves.js';
import {
  BGM_ID_MAX, SFX_ID_MAX, BGM_SCENE_DEFAULT,
  resolveSceneMusic, bgmSrc,
  createRoP3AudioAdapter,
} from '../src/ui/rop3/audio.js';
import { FUNCTION_WIDTHS_ROP3 } from '../src/game/rop3/opcode.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { cases as rop3Cases } from './headless/rop3-cases.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const TALLIES = JSON.parse(
  fs.readFileSync(path.join(here, 'fixtures', 'rop3-save-audio', 'tallies.json'), 'utf8'),
);
const mapsJson = JSON.parse(
  fs.readFileSync(path.join(here, '..', 'public', 'assets3', 'maps.json'), 'utf8'),
);

/* ------------------------------------------------- samples (codec needs full rows) -- */

function sampleGame() {
  const bank = (n, seed) => Array.from({ length: n }, (_, i) => (i * 7 + seed) % 256);
  return {
    timerVisible: 1, rTimerVisible: 0, chapterTimerOn: 1,
    timerLimitMs: 3_600_000, rTimerLimitMs: -1000,
    analogKey0: [0, 4, 9, 2],
    isMiniMapOn: 1, mapId: 23, miniMapIdx: 5, heroChar: 2,
    tickTime: -1, tickEvtNum: 40,
    timeCharCurIdx: 1, timeTimeCurIdx: 7, goalIdx: -1,
    charHp: [50, 3, 7, 12, 0],
    switchCharBytes: bank(4, 1), passCharBytes: bank(4, 2),
    swEventBytes: bank(0x5e, 3), swSituBytes: bank(8, 4), eachMapSituBytes: bank(7, 5),
    norObjBytes: bank(0x114, 6), doorBytes: bank(0x45, 7), doorExistBytes: bank(0x45, 8),
    topObjBytes: bank(0x45, 9), topObjMotBytes: bank(0x8a, 10), parObjBytes: bank(0x23, 11),
    zoneObjBytes: bank(0x98, 12),
    timelineBytes: new Array(0x84).fill(0xff).map((v, i) => (i % 11 === 0 ? 3 : v)),
    timelineCharBytes: bank(4, 14),
    itemSlots: [1, 5, -90, 0],
  };
}

function sampleProfile() {
  const bank = (n, seed) => Array.from({ length: n }, (_, i) => (i * 5 + seed) % 256);
  return {
    clearCnt: 1, saveCnt: 9, invenCnt: 12, timeLCnt: 3, compPercent: 44,
    rankFlag: 1, rankFrameTimeMs: 1234567890123,
    endSwitchBytes: [0b10101010, 0xff, 0x01, 0x2a],
    missionSwitchBytes: bank(3, 1), listUpCharBytes: bank(4, 2),
    profileSwitchBytes: bank(0x1a, 3),
    playTimeMs: 54321, rankTimeMs: 999999999,
    selectSwitchBytes: bank(0x47, 4),
    keywordSwitchBytes: bank(0x35, 5),
    showCharBytes: bank(4, 6), miniMapBytes: bank(6, 7),
    padC9: 0,
  };
}

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

function makeSession() {
  const game = { ...sampleGame(), mapId: 23, itemSlots: [1, -90, 7] };
  const profile = { ...sampleProfile() };
  return {
    game,
    profile,
    installed: [],
    saveGameState() {
      return { game: this.game, profile: this.profile, item: { itemSlots: this.game.itemSlots } };
    },
    installRunSave(decoded, opts) { this.installed.push({ decoded, opts }); },
    // [p3-G3] no-incsavecnt-on-save: saveType(0) @0x4f180 runs GameData_incSaveCnt
    // @0x4f0fc BEFORE the trio; the adapter requires the seam (fail-closed).
    // game.saveCnt is the live cell (state3.js kg_h+0x01 lane list) — the
    // profile.saveCnt seed here is the projection's OUTPUT, never its input.
    incSaveCnt() { return incSaveCntRoP3(this.game); },
  };
}

/* ------------------------------------------- 1. run-envelope on-disk shape -- */

test('twin: saveRun envelope is format+triple-halves, exact hex lengths, no option lane', () => {
  const session = makeSession();
  const storage = fakeStorage();
  const published = {};
  const adapter = createRoP3SavesAdapter({
    storage, session, publish: (k, v) => { published[k] = String(v); },
  });
  assert.equal(adapter.saveRun(), true);
  const env = JSON.parse(storage.data['roomofprey3.save.run']);
  // Twin of rop4-save-host "run checkpoint carries no option lane".
  assert.deepEqual(Object.keys(env).sort(), ['dg_u', 'format', 'it_e', 'kg_h', 'savedAtMs']);
  assert.equal(env.format, 'roomofprey3-native-save-v1'); // src/ui/rop3/saves.js:39,129
  assert.equal(env.kg_h.length, PROFILE_SAVE_BYTES * 2); // 202 B -> 404 hex
  assert.equal(env.dg_u.length, RUN_SAVE_BYTES * 2); // 1099 B -> 2198 hex
  assert.equal(env.it_e.length, ITEM_SAVE_BYTES * 2); // 32 B -> 64 hex
  assert.equal(published.rop3SaveStored, '202+1099+32B@roomofprey3.save.run');
  assert.equal(adapter.envelopeKeys.runKey, ROP3_PACK.storage.savePrefix + 'run');
});

/* --------------------------------- 2. profile envelope, version, defaults -- */

test('twin: profile envelope carries format+version; foreign/corrupt falls back to the native default row', () => {
  const storage = fakeStorage();
  const adapter = createRoP3SavesAdapter({ storage, publish: () => {} });
  assert.ok(adapter.saveProfile({ options: [1, 1, 1, 4, 0, 1, 0], endings: [1, 2, 3, 4] }));
  const env = JSON.parse(storage.data['roomofprey3.profile']);
  assert.equal(env.format, ROP3_PACK.storage.profileFormat); // 'roomofprey3-profile-v1'
  assert.equal(env.format, 'roomofprey3-profile-v1');
  assert.equal(env.version, 1);
  assert.deepEqual(env.options, [1, 1, 1, 4, 0, 1, 0]);
  assert.deepEqual(env.endings, [1, 2, 3, 4]);
  assert.deepEqual(adapter.loadProfile(), { options: [1, 1, 1, 4, 0, 1, 0], endings: [1, 2, 3, 4], via: 'profile' });

  // Twin of rop4-save-host "foreign pack envelope refused": a foreign or
  // corrupt profile never throws — it falls back to the native default row.
  const foreign = fakeStorage({
    'roomofprey3.profile': JSON.stringify({ ...env, format: 'roomofprey2-native-save-v1' }),
  });
  const fb = createRoP3SavesAdapter({ storage: foreign, publish: () => {} }).loadProfile();
  assert.equal(fb.via, 'default');
  assert.deepEqual(fb.options, [3, 1, 1, 4, 0, 1, 0]); // src/ui/rop3/saves.js:221
  const corrupt = fakeStorage({ 'roomofprey3.profile': '{not json' });
  assert.equal(createRoP3SavesAdapter({ storage: corrupt, publish: () => {} }).loadProfile().via, 'default');
});

/* ------------------------------------------------- 3. hasRunSave triple gate -- */

test('twin: hasRunSave refuses a trio with ANY short half (the bag-less title probe)', () => {
  const session = makeSession();
  const good = fakeStorage();
  createRoP3SavesAdapter({ storage: good, session, publish: () => {} }).saveRun();
  const env = JSON.parse(good.data['roomofprey3.save.run']);
  const mk = (patch) => fakeStorage({
    'roomofprey3.save.run': JSON.stringify({ ...env, ...patch }),
  });
  assert.equal(createRoP3SavesAdapter({ storage: good }).hasRunSave(), true);
  // Twin of rop2-save-inventory "title probe refuses a bag-less envelope".
  assert.equal(
    createRoP3SavesAdapter({ storage: mk({ it_e: env.it_e.slice(0, 8) }) }).hasRunSave(),
    false, 'short it_e offers no Continue',
  );
  assert.equal(
    createRoP3SavesAdapter({ storage: mk({ kg_h: env.kg_h.slice(0, 8) }) }).hasRunSave(),
    false, 'short kg_h offers no Continue',
  );
  assert.equal(
    createRoP3SavesAdapter({ storage: mk({ dg_u: env.dg_u.slice(0, 8) }) }).hasRunSave(),
    false, 'short dg_u offers no Continue',
  );
  assert.deepEqual({ ...RECORD_NAMES }, { kg: 'kg_h', dg: 'dg_u', it: 'it_e' });
});

/* -------------------------------------------------- 4. published load strings -- */

test('twin: loadRun publishes full:/restart:1099B (the 508B-class pin)', () => {
  const session = makeSession();
  const storage = fakeStorage();
  const published = {};
  const adapter = createRoP3SavesAdapter({
    storage, session, publish: (k, v) => { published[k] = String(v); },
  });
  assert.equal(adapter.saveRun(), true);
  assert.ok(adapter.loadRun({ full: true }));
  // Twin of rop2-save-inventory 'full:508B': the run byte count rides the string.
  assert.equal(published.rop3SaveLoaded, `full:${RUN_SAVE_BYTES}B`);
  assert.equal(published.rop3SaveLoaded, 'full:1099B');
  assert.ok(adapter.loadRun({ full: false }));
  assert.equal(published.rop3SaveLoaded, 'restart:1099B');
});

/* --------------------------------------------------- 5. audio corpus tallies -- */

function walkPack3Audio() {
  const widths = FUNCTION_WIDTHS_ROP3;
  let chunks = 0;
  let c91 = 0;
  let c92 = 0;
  let c28 = 0;
  const h91 = {};
  const h92 = {};
  for (let i = 0; i < mapsJson.scenes.length; i += 1) {
    for (const ch of mapsJson.scenes[i].functions?.chunks ?? []) {
      chunks += 1;
      const bytes = Buffer.from(ch.hex, 'hex');
      let p = 0;
      while (p < bytes.length) {
        const op = bytes[p];
        p += 1;
        const w = widths[op];
        const ops = bytes.slice(p, p + w);
        p += w;
        if (op === 91) {
          c91 += 1;
          const v = ops[0] > 127 ? ops[0] - 256 : ops[0];
          h91[v] = (h91[v] || 0) + 1;
        } else if (op === 92) {
          c92 += 1;
          h92[ops[0]] = (h92[ops[0]] || 0) + 1;
        } else if (op === 28) {
          c28 += 1;
        }
      }
    }
  }
  return { chunks, c91, c92, c28, h91, h92 };
}

test('twin: corpus tallies 865 op91 + 2341 op92 + 26 op28 over 3774 chunks, all in bounds', () => {
  // Twin of rop2-audio corpus walk (475/1579/63) and rop4-audio 1462/4966.
  // The op28 release count (26) is pinned nowhere else.
  assert.equal(mapsJson.scenes.length, 221);
  assert.equal(mapsJson.scenes.length, TALLIES.pack3.scenes);
  const { chunks, c91, c92, c28, h91, h92 } = walkPack3Audio();
  assert.equal(chunks, 3774);
  assert.equal(c91, 865);
  assert.equal(c92, 2341);
  assert.equal(c28, 26);
  assert.equal(TALLIES.pack3.c28, 26);
  // Every op91 operand is a mode (-1 stop, 100 scene-default) or a track.
  for (const v of Object.keys(h91).map(Number)) {
    assert.ok(v === -1 || v === BGM_SCENE_DEFAULT || (v >= 0 && v <= BGM_ID_MAX),
      `op91 operand ${v} outside {-1, 0..15, 100}`);
  }
  // Every op92 operand is a served effect.
  for (const v of Object.keys(h92).map(Number)) {
    assert.ok(v >= 0 && v <= SFX_ID_MAX, `op92 operand ${v} outside 0..32`);
  }
  assert.deepEqual(h91, Object.fromEntries(
    Object.entries(TALLIES.pack3.h91).map(([k, v]) => [Number(k), v]),
  ));
  assert.deepEqual(h92, Object.fromEntries(
    Object.entries(TALLIES.pack3.h92).map(([k, v]) => [Number(k), v]),
  ));
  // The signed split the reducer depends on: 374 stops, 10 restores.
  assert.equal(h91[-1], 374);
  assert.equal(h91[100], 10);
  // SFX 27/30 served but never referenced; everything else 0..32 is.
  assert.deepEqual(
    [...Array(33).keys()].filter((u) => !(u in h92)),
    [27, 30],
  );
  assert.equal(h92[7], 507, 'most frequent scripted cue');
});

/* ------------------------------------------------- 6. scene-music histogram -- */

test('twin: scene-header music distribution over 221 scenes, every default resolves', () => {
  // Twin of rop2-audio "156 banks" histogram pin.
  const hist = {};
  for (const sc of mapsJson.scenes) hist[sc.header.music] = (hist[sc.header.music] || 0) + 1;
  assert.deepEqual(hist, Object.fromEntries(
    Object.entries(TALLIES.pack3.musicHist).map(([k, v]) => [Number(k), v]),
  ));
  assert.deepEqual(hist, {
    0: 10, 1: 11, 2: 5, 3: 6, 4: 1, 5: 20,
    8: 12, 9: 11, 12: 47, 14: 1, 255: 97,
  });
  // 97 silent scenes; the loudest default is 12 (47 scenes); 6/7/10/11/13/15
  // never default but all resolve through the scripted op91 stream (twin test 5).
  for (const value of Object.keys(hist).map(Number)) {
    if (value === 255) continue;
    const { trackId } = resolveSceneMusic(value);
    assert.ok(trackId !== null && trackId <= BGM_ID_MAX, `scene default ${value} resolves`);
    assert.ok(bgmSrc(trackId).endsWith('.ogg'));
  }
});

/* --------------------------------------- 7. sync-BGM / settle-blocked gap -- */

test('twin: adapter publishes BGM synchronously but blocked only on promise settle', async () => {
  // Twin of rop2-audiored claim 3, proved against the real pack-3 adapter
  // with a deferred play() promise (no browser).
  const published = Object.create(null);
  let settle;
  const gate = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  const adapter = createRoP3AudioAdapter({
    publish: (key, value) => { published[key] = String(value); },
    createPlayer: () => ({ loop: false, play: () => gate, pause() {} }),
  });
  adapter.mount();
  adapter.handle({ type: 'map', music: 5 });
  assert.equal(published.rop3AudioBgm, 'bgm:5', 'BGM intent published synchronously');
  assert.equal(
    published.rop3AudioBlocked ?? null, null,
    'blocked is NOT published synchronously — the settle race window',
  );
  settle.resolve();
  await gate.then(() => null, () => null);
  await new Promise((r) => { setTimeout(r, 0); });
  assert.equal(published.rop3AudioBlocked, '0', 'promise resolve settles the marker to 0');
});

test('twin: a rejected play() settles the marker to 1 (still loud, still gated)', async () => {
  const published = Object.create(null);
  const adapter = createRoP3AudioAdapter({
    publish: (key, value) => { published[key] = String(value); },
    createPlayer: () => ({
      loop: false,
      play: () => Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })),
      pause() {},
    }),
  });
  adapter.mount();
  adapter.handle({ type: 'map', music: 1 });
  assert.equal(published.rop3AudioBgm, 'bgm:1', 'bgm intent published even when blocked');
  await new Promise((r) => { setTimeout(r, 25); });
  assert.equal(published.rop3AudioBlocked, '1', 'autoplay block settles the marker to 1');
  assert.equal(adapter.noteGesture(), true, 'gesture retries the blocked BGM through the direct-play path');
});

/* -------------------------------------------- 8. title-BGM case registered -- */

test('twin: rop3-title-bgm is registered as the pack-3 browser-live audio case', () => {
  // Twin of rop2-audiored claim 1. The browser run itself stays in the
  // headless lane (never executed here); this pins the registration only.
  const c = rop3Cases.find((entry) => entry.id === 'rop3-title-bgm');
  assert.ok(c, 'case present in the committed registry');
  assert.equal(c.layer, 'browser-live', 'browser-live layer');
  assert.ok(c.tags.includes('rop3'), 'rop3 tag');
  assert.ok(c.tags.includes('audio'), 'audio tag');
  assert.ok(
    String(c.run).includes("st.audioBgm === 'bgm:0'"),
    'poll still requires bgm:0 (title BGM track 0)',
  );
});
