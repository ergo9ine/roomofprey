/** Pack-1 vs pack-3 audio parity (twin job, owns this file only).
 *
 *  Re-measures the series audio census from the committed manifests (the
 *  "180 tracks" mis-record — pack 1's 20 were omitted — must never recur:
 *  20 + 44 + 49 + 87 = 200), pins the pack-1/pack-3 namespace split
 *  (pack 1's leading-underscore names vs pack 3's), the opcode renumbering
 *  (pack-1 SFX op52 / cond-1 BGM vs pack-3 op92 / op91 / op28), and the
 *  pack-1 corpus at honest depth (328 op52 sites all 0..10, 71 map musicIds).
 *  No browser, no images: ids, counts, byte lengths only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS, CONDITION_WIDTHS } from '../src/game/script.js';
import { FUNCTION_WIDTHS_ROP3 } from '../src/game/rop3/opcode.js';
import { ROP1_PACK, ROP3_PACK } from '../src/game/registry.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const TALLIES = JSON.parse(
  fs.readFileSync(path.join(here, 'fixtures', 'rop3-save-audio', 'tallies.json'), 'utf8'),
);
const man1 = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'manifest.json'), 'utf8'));
const man2 = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets2', 'manifest.json'), 'utf8'));
const man3 = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets3', 'manifest.json'), 'utf8'));
const audio4 = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets4', 'audio.json'), 'utf8'));
const maps1 = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'maps.json'), 'utf8'));

/* ------------------------------------------------- census, re-measured -- */

test('parity: series audio census is 20 + 44 + 49 + 87 = 200 tracks', () => {
  assert.equal(man1.audio.length, 20, 'pack 1: 20 served tracks');
  assert.equal(man2.audio.length, 44, 'pack 2: 44 served tracks');
  assert.equal(man3.audio.length, 49, 'pack 3: 49 served tracks');
  assert.equal(audio4.tracks.length, 87, 'pack 4: 87 served tracks');
  assert.equal(20 + 44 + 49 + 87, 200);
  assert.equal(TALLIES.totalTracks, 200);
  assert.equal(TALLIES.pack1.tracks.total, 20);
  assert.equal(TALLIES.pack3.tracks.total, 49);
  const bgm1 = man1.audio.filter((a) => a.name.startsWith('snd/_S_BG_'));
  const sfx1 = man1.audio.filter((a) => a.name.startsWith('snd/_S_EFF_'));
  assert.equal(bgm1.length, 9, 'pack-1 BGM 00..08');
  assert.equal(sfx1.length, 11, 'pack-1 SFX 00..10');
  const bgm3 = man3.audio.filter((a) => a.name.startsWith('snd/S_BG_'));
  const sfx3 = man3.audio.filter((a) => a.name.startsWith('snd/S_EFF_'));
  assert.equal(bgm3.length, 16, 'pack-3 BGM 00..15');
  assert.equal(sfx3.length, 33, 'pack-3 SFX 00..32');
});

/* ------------------------------------------- namespace split (the _ gap) -- */

test('parity: pack-1 names carry the leading underscore pack 3 dropped', () => {
  // Twin of the rop2-audio "NO RoP1 leading underscore" pin, both directions.
  assert.equal(ROP1_PACK.audio.bgmPrefix, 'snd/_S_BG_');
  assert.equal(ROP1_PACK.audio.sfxPrefix, 'snd/_S_EFF_');
  assert.equal(ROP3_PACK.audio.bgmPrefix, 'snd/S_BG_');
  assert.equal(ROP3_PACK.audio.sfxPrefix, 'snd/S_EFF_');
  for (const a of man1.audio) assert.ok(!a.name.startsWith('snd/S_BG_') && !a.name.startsWith('snd/S_EFF_'),
    `pack-1 track without underscore would collide: ${a.name}`);
  for (const a of man3.audio) assert.ok(!a.name.includes('_S_'),
    `pack-3 track with underscore would miss its resolver: ${a.name}`);
  assert.deepEqual(
    man1.audio.filter((a) => a.name.startsWith('snd/_S_BG_')).map((a) => a.name),
    Array.from({ length: 9 }, (_, i) => `snd/_S_BG_${String(i).padStart(2, '0')}.ogg`),
  );
});

/* ------------------------------------------------- id subset relations -- */

test('parity: pack-1 BGM ids 0..8 are a strict subset of pack-3 ids 0..15', () => {
  const ids1 = man1.audio
    .filter((a) => a.name.startsWith('snd/_S_BG_'))
    .map((a) => Number(a.name.slice(-6, -4)));
  const ids3 = man3.audio
    .filter((a) => a.name.startsWith('snd/S_BG_'))
    .map((a) => Number(a.name.slice(-6, -4)));
  assert.deepEqual(ids1, [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(ids3, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  for (const id of ids1) assert.ok(ids3.includes(id), `pack-1 BGM ${id} resolves in the pack-3 namespace`);
  assert.deepEqual(ids3.filter((id) => !ids1.includes(id)), [9, 10, 11, 12, 13, 14, 15]);
});

test('parity: pack-1 SFX ids 0..10 are a strict subset of pack-3 ids 0..32', () => {
  const ids1 = man1.audio
    .filter((a) => a.name.startsWith('snd/_S_EFF_'))
    .map((a) => Number(a.name.slice(-6, -4)));
  const ids3 = man3.audio
    .filter((a) => a.name.startsWith('snd/S_EFF_'))
    .map((a) => Number(a.name.slice(-6, -4)));
  assert.deepEqual(ids1, [...Array(11).keys()]);
  assert.deepEqual(ids3, [...Array(33).keys()]);
  for (const id of ids1) assert.ok(ids3.includes(id), `pack-1 SFX ${id} resolves in the pack-3 namespace`);
});

/* ------------------------------------------------------- opcode geometry -- */

test('parity: SFX stays width-1 across the renumber (op52 -> op92); BGM moves cond-1 -> op91', () => {
  assert.equal(FUNCTION_WIDTHS.length, 60, 'pack-1 function space');
  assert.equal(FUNCTION_WIDTHS[52], 1, 'pack-1 effect sound op52 takes one byte');
  assert.equal(CONDITION_WIDTHS[1], 2, 'pack-1 BGM selection cond-1 takes (bgmId, enabled)');
  assert.equal(FUNCTION_WIDTHS_ROP3.length, 107, 'pack-3 function space');
  assert.equal(FUNCTION_WIDTHS_ROP3[91], 1, 'pack-3 set-BGM op91 takes one byte');
  assert.equal(FUNCTION_WIDTHS_ROP3[92], 1, 'pack-3 SFX op92 takes one byte');
  assert.equal(FUNCTION_WIDTHS_ROP3[28], 0, 'pack-3 release op28 takes none');
});

/* --------------------------------------------- pack-1 corpus, measured -- */

test('parity: pack-1 corpus — 328 op52 sites over 1017 chunks, ids exactly 0..10', () => {
  assert.equal(maps1.mapCount, 71);
  assert.equal(maps1.maps.length, 71);
  let chunks = 0;
  let c52 = 0;
  const h52 = {};
  for (const mp of maps1.maps) {
    for (const ch of mp.functions.chunks) {
      chunks += 1;
      const bytes = Buffer.from(ch.hex, 'hex');
      let p = 0;
      while (p < bytes.length) {
        const op = bytes[p];
        p += 1;
        const w = FUNCTION_WIDTHS[op];
        const ops = bytes.slice(p, p + w);
        p += w;
        if (op === 52) {
          c52 += 1;
          h52[ops[0]] = (h52[ops[0]] || 0) + 1;
        }
      }
    }
  }
  assert.equal(chunks, 1017);
  assert.equal(c52, 328);
  assert.equal(TALLIES.pack1.op52Sites, 328);
  // Every served pack-1 SFX is referenced; nothing referenced is unserved —
  // compare pack 3 (27/30 dead weight) and pack 4 (40/50/53/64 dead weight).
  assert.deepEqual(Object.keys(h52).map(Number).sort((a, b) => a - b), [...Array(11).keys()]);
  assert.deepEqual(h52, Object.fromEntries(
    Object.entries(TALLIES.pack1.op52).map(([k, v]) => [Number(k), v]),
  ));
});

test('parity: pack-1 map musicIds — 71 maps, BGM 7 never a scene default', () => {
  const hist = {};
  for (const mp of maps1.maps) hist[mp.musicId] = (hist[mp.musicId] || 0) + 1;
  assert.deepEqual(hist, { 0: 6, 1: 3, 2: 32, 3: 24, 4: 1, 5: 2, 6: 2, 8: 1 });
  assert.deepEqual(hist, Object.fromEntries(
    Object.entries(TALLIES.pack1.musicHist).map(([k, v]) => [Number(k), v]),
  ));
  // Scene-default claim only (cond-1 scripted selections are a separate
  // mechanism): every map default lands on a served pack-1 BGM track.
  const served = new Set(man1.audio.filter((a) => a.name.startsWith('snd/_S_BG_'))
    .map((a) => Number(a.name.slice(-6, -4))));
  for (const id of Object.keys(hist).map(Number)) assert.ok(served.has(id), `musicId ${id} served`);
});
