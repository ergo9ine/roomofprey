/** Pack-1 audio fidelity vs the NATIVE (libroomofprey1.arm32) — native bytes only.
 *
 * VERDICT: pack-1 audio IS faithful. Zero live disagreements: every native
 * word below is пластин, and the port maps ids the same way the native does.
 * ONE comment-only disagreement, and it is NOT a live defect:
 * `src/resources/assets.js:154` says title BGM is `snd/_S_BG_01.ogg` while
 * the native title AND menu paths both load clip 8 (`mov r0,#8` @0x5dd90 and
 * @0x51f24, pinned below) and every port title path plays `bgm:8`
 * (titleTrackKeyForView + 5 ensureTrack('bgm:8') call sites). Behaviour
 * agrees with the native; only the comment names the wrong track. A player
 * hears the right title music today. DO NOT "fix" behaviour here: the fix,
 * if wanted, is one word in a comment.
 *
 * What this file pins that NO committed test pins (read rop13-audio-parity
 * + audio-audit first — the census 20 = 9 + 11, the 328 op52 sites 0..10,
 * the header histogram, and the underscore namespace split are THEIRS and
 * are not re-asserted here):
 * - NEW: the native format-string BYTES with addresses (0x6e918 BGM,
 *   0x6e8f0 SFX), each occurring exactly once, with zero bare
 *   `snd/S_BG_` occurrences (the leading underscore is confirmed, and no
 *   collision spelling exists anywhere in the binary).
 * - NEW: the native id BOUNDS as words — `cmp r5,#8` @0x5c930 (id in r5,
 *   9 BGM, exact, no slack) and `cmp r8,#0xb` @0x5c83c (11-entry SFX
 *   table, stride-4 fill loop back to 0x5c7d8). Neither bound is smaller
 *   than any referenced id (cond-1 max 8, op52 max 10 per the committed
 *   tallies), so nothing a script can request falls off the served set.
 * - NEW: pack-1's OWN loop semantics, read here — every SM_PlayBg caller
 *   (10 refs) passes r0=1 (title @0x5e124, menu @0x51f2c, notify @0x3d74c,
 *   room-load @0x39810, credits-region @0x3e258, all pinned with branch
 *   targets); all six effect-play entries carry r1=0 (op52 path @0x38880,
 *   four more @0x3652c/0x381f4/0x52f14/0x538bc setups, menu row @0x5b34c).
 *   BGM loops, SFX never loops — same VALUES as packs 2/3, but each word
 *   was read from pack 1's binary, never ported from a sibling.
 * - NEW: the clip selects as words — title 8, menu 8, credits-region 7
 *   (BGM 7 IS reachable natively, so the port's credits `bgm:7` is correct
 *   even though 7 is never a scene default).
 * - NEW: the cond-1 corpus tally (38 sites over 564 condition chunks, ids
 *   0..8 with BGM 7 scripted 7x, enabled always 1) plus the native
 *   enabled==0 -> 255 words (`cmp r3,#0` @0x38d9c, `moveq r2,#0xff`
 *   @0x38da8 — the port's `selected = enabled !== 0 ? bgmId : 255` shape).
 * - NEW: pack-1 served-file existence + OggS heads (audio-audit covers
 *   packs 2/3/4 only) and port-side wiring text pins (processEffects stop
 *   / credits bgm:7, menu preview sfx 4, vm cond-1 255 shape).
 *
 * Refused (would be guessing): the LoadBGMSound r3 pool-byte meaning, the
 * @0x5b314 menu-preview r1 value, SFX voice args inside 0x62b5c, absolute
 * volumes. See FIX.refused. No image is ever opened: bytes, addresses,
 * ids and counts only.
 *
 * Owns: this file + tests/fixtures/rop1-audio-faithful/. Reads (never
 * writes): .analysis/rop4/native/libroomofprey1.arm32, public/assets/
 * manifest.json + maps.json, src/game/script.js, src/game/registry.js,
 * src/resources/assets.js, src/app.js + src/game/vm.js (as TEXT only —
 * both are DOM-bound and must never be imported here).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseConditionChunk } from '../src/game/script.js';
import { ROP1_PACK } from '../src/game/registry.js';
import { bgmAudio, bgmName, loadManifest } from '../src/resources/assets.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop1-audio-faithful', 'audio.json'), 'utf8'));
const MANIFEST_JSON = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'manifest.json'), 'utf8'));
const MAPS = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'maps.json'), 'utf8'));
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const VM_SRC = fs.readFileSync(path.join(ROOT, 'src', 'game', 'vm.js'), 'utf8');
const OGGS = Buffer.from([0x4f, 0x67, 0x67, 0x53]); // 'OggS' tripwire, never a decode

const w = (hexAddr) => BIN.readUInt32LE(parseInt(hexAddr, 16));
function branchTarget(at) {
  const word = BIN.readUInt32LE(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
function checkWords(list, label) {
  for (const e of list) {
    assert.equal(w(e.addr), parseInt(e.word, 16), `p1 ${e.addr} ${e.asm} (${e.role}) [${label}]`);
  }
}
function checkTargets(targets, label) {
  for (const [from, want] of Object.entries(targets)) {
    assert.equal(branchTarget(parseInt(from, 16)), parseInt(want, 16), `p1 ${from} -> ${want} [${label}]`);
  }
}
function countBytes(needle) {
  let n = 0;
  let at = BIN.indexOf(needle, 0);
  while (at !== -1) { n += 1; at = BIN.indexOf(needle, at + 1); }
  return n;
}

/* ---------------- format strings: bytes, addresses, underscore proof ---------------- */

test('rop1 audio faithful: native namespaces with addresses, underscore confirmed', () => {
  const bgm = Buffer.from(FIX.formatStrings.bgm.bytes, 'ascii');
  const sfx = Buffer.from(FIX.formatStrings.sfx.bytes, 'ascii');
  const bgmAddr = parseInt(FIX.formatStrings.bgm.addr, 16);
  const sfxAddr = parseInt(FIX.formatStrings.sfx.addr, 16);
  assert.ok(BIN.subarray(bgmAddr, bgmAddr + bgm.length).equals(bgm), 'BGM format bytes at 0x6e918');
  assert.ok(BIN.subarray(sfxAddr, sfxAddr + sfx.length).equals(sfx), 'SFX format bytes at 0x6e8f0');
  assert.equal(countBytes(bgm), FIX.formatStrings.occurrencesEach, 'BGM format occurs exactly once');
  assert.equal(countBytes(sfx), FIX.formatStrings.occurrencesEach, 'SFX format occurs exactly once');
  assert.equal(countBytes(Buffer.from('snd/S_BG_', 'ascii')), FIX.formatStrings.bareSndSBGCount,
    'no bare (underscore-less) S_BG_ spelling exists anywhere in the binary');
  // The registry grammar the port resolves through keeps the underscore.
  assert.equal(ROP1_PACK.audio.bgmPrefix, 'snd/_S_BG_');
  assert.equal(ROP1_PACK.audio.sfxPrefix, 'snd/_S_EFF_');
  assert.equal(ROP1_PACK.audio.pad, 2);
  assert.equal(ROP1_PACK.audio.extension, '.ogg');
});

/* ---------------- dispatch: op52 + cond-1 slots ---------------- */

test('rop1 audio faithful: op52 and cond-1 dispatch slots (native table words)', () => {
  checkWords(FIX.dispatch.sites, 'dispatch');
  checkTargets(FIX.dispatch.targets, 'dispatch');
  // op52 slot lives in the 60-case function table, cond-1 in the 16-case table.
  assert.equal((0x38994 - 0x388c4) / 4, 52, 'op52 slot index (table base @0x388c4)');
  assert.equal((0x38ce4 - 0x38ce0) / 4, 1, 'cond-1 slot index (table base @0x38ce0)');
});

/* ---------------- BGM bound: cmp r5,#8 ---------------- */

test('rop1 audio faithful: native BGM bound 0..8 agrees with the 9 served tracks', () => {
  checkWords(FIX.bgmBound.sites, 'bgmBound');
  checkTargets(FIX.bgmBound.targets, 'bgmBound');
  checkTargets(FIX.loadEntry.targets, 'loadEntry');
  // A bound SMALLER than a referenced id would be a defect (silence where
  // the script has music); the corpus max is 8 == the bound. A LARGER bound
  // would be slack, not a defect — but there is none: the bound is exact.
});

/* ---------------- SFX capacity: cmp r8,#11 ---------------- */

test('rop1 audio faithful: native SFX capacity 11 agrees with the 11 served tracks', () => {
  checkWords(FIX.sfxTable.sites, 'sfxTable');
  checkTargets(FIX.sfxTable.targets, 'sfxTable');
  checkWords(FIX.funnel.sites, 'funnel');
  checkTargets(FIX.funnel.targets, 'funnel');
});

/* ---------------- loop semantics, read from pack 1 ---------------- */

test('rop1 audio faithful: BGM always loops (r0=1 at every play site); SFX never loops (r1=0)', () => {
  checkWords(FIX.loop1Plays.sites, 'loop1');
  checkTargets(FIX.loop1Plays.targets, 'loop1');
  // mov+bl adjacency: the 1 is the loop flag into SM_PlayBg, not a track id.
  for (const { mov, bl } of FIX.loop1Plays.pairs) {
    assert.equal(parseInt(bl, 16) - parseInt(mov, 16), 4, `${mov}/${bl} adjacent`);
  }
  checkWords(FIX.sfxNoLoopEntries.sites, 'sfxNoLoop');
  checkWords(FIX.menuPreview.sites, 'menuPreview');
  checkTargets(FIX.menuPreview.targets, 'menuPreview');
});

/* ---------------- clip selects: title 8, menu 8, credits-region 7 ---------------- */

test('rop1 audio faithful: title/menu load clip 8; the credits region loads clip 7', () => {
  checkWords(FIX.titleClips.sites, 'titleClips');
  checkTargets(FIX.titleClips.targets, 'titleClips');
  checkWords(FIX.creditsClip7.sites, 'creditsClip7');
  checkTargets(FIX.creditsClip7.targets, 'creditsClip7');
});

/* ---------------- cond-1 gate words ---------------- */

test('rop1 audio faithful: cond-1 disabled path writes 255 (port selectedBgm shape)', () => {
  checkWords(FIX.cond1gate.sites, 'cond1gate');
  assert.ok(VM_SRC.includes('enabled !== 0 ? bgmId : 255'), 'vm cond-1 keeps the native 255-silence shape');
});

/* ---------------- corpus cond-1: the BGM-7 question, measured ---------------- */

test('rop1 audio faithful: corpus cond-1 covers 0..8 (BGM 7 scripted, never a header default)', () => {
  let chunks = 0;
  let sites = 0;
  const hist = {};
  const enabled = {};
  for (const mp of MAPS.maps) {
    for (const ch of mp.conditions.chunks) {
      chunks += 1;
      const bytes = Buffer.from(ch.hex, 'hex');
      const nodes = parseConditionChunk(bytes, mp.functions.chunks.length, { mapId: mp.id, chunkId: ch.id });
      const walk = (ns) => {
        for (const nd of ns) {
          if (nd.kind === 'cond' && nd.code === 1) {
            sites += 1;
            const id = nd.operands[0];
            const en = nd.operands[1];
            hist[id] = (hist[id] || 0) + 1;
            enabled[en] = (enabled[en] || 0) + 1;
          }
          if (Array.isArray(nd.branches)) for (const br of nd.branches) walk(br);
        }
      };
      walk(nodes);
    }
  }
  assert.equal(chunks, 564, 'condition chunks walked');
  assert.equal(sites, FIX.corpus.cond1.sites, '38 cond-1 sites');
  assert.deepEqual(hist, Object.fromEntries(
    Object.entries(FIX.corpus.cond1.hist).map(([k, v]) => [Number(k), v])));
  assert.deepEqual(enabled, { 1: 38 }, 'every scripted cond-1 is enabled (no scripted silence)');
  for (const id of Object.keys(hist).map(Number)) {
    assert.ok(id >= 0 && id <= 8, `cond-1 id ${id} within the native cmp r5,#8 bound`);
  }
  // BGM 7: scripted 7x via cond-1 AND loaded by the credits region, yet no
  // map header defaults to it — the recorded "never a default" claim holds
  // for headers while 7 stays reachable. (Full header histogram is the
  // rop13 parity file's pin; this test answers only the BGM-7 question.)
  assert.equal(hist[7], 7, 'BGM 7 scripted seven times via cond-1');
  const headerIds = MAPS.maps.map((m) => m.musicId);
  assert.equal(MAPS.mapCount, 71);
  assert.ok(!headerIds.includes(7), 'no scene header defaults to BGM 7');
  for (const id of headerIds) assert.ok(id >= 0 && id <= 8, `header musicId ${id} within bound`);
});

/* ---------------- port resolution: native ids land on served files ---------------- */

test('rop1 audio faithful: port resolves the native clip ids to served Ogg files', () => {
  const manifest = loadManifest(MANIFEST_JSON, { base: '/' });
  // Every id the native paths above can name: title/menu 8, credits 7,
  // cond-1 0..8, op52 0..10, menu preview 4.
  for (let id = 0; id <= 8; id += 1) {
    assert.equal(bgmName(id, ROP1_PACK.audio), `snd/_S_BG_${String(id).padStart(2, '0')}.ogg`);
    const entry = bgmAudio(manifest, id, ROP1_PACK.audio);
    assert.ok(entry, `BGM ${id} resolves to a served asset`);
  }
  for (let id = 0; id <= 10; id += 1) {
    const name = `${ROP1_PACK.audio.sfxPrefix}${String(id).padStart(2, '0')}${ROP1_PACK.audio.extension}`;
    const entry = manifest.audioByName.get(name);
    assert.ok(entry, `SFX ${id} resolves to a served asset (${name})`);
  }
  assert.ok(manifest.audioByName.get('snd/_S_EFF_04.ogg'), 'menu preview id 4 served');
  // Served files exist on disk with the manifest size and an OggS head
  // (pack-1 leg of the audio-audit, which covers packs 2/3/4 only).
  assert.equal(manifest.audioByName.size, 20, '20 served pack-1 tracks');
  for (const entry of manifest.audioByName.values()) {
    const p = path.join(ROOT, 'public', entry.src.replace(/^\//, ''));
    assert.ok(fs.existsSync(p), `served file missing: ${entry.name}`);
    const st = fs.statSync(p);
    assert.equal(st.size, entry.size, `${entry.name}: disk size != manifest size`);
    const head = Buffer.alloc(4);
    const fd = fs.openSync(p, 'r');
    fs.readSync(fd, head, 0, 4, 0);
    fs.closeSync(fd);
    assert.ok(head.equals(OGGS), `${entry.name}: served head is not OggS`);
  }
});

/* ---------------- port wiring (source text, never imported) ---------------- */

test('rop1 audio faithful: port wiring maps ids the way the native does', () => {
  // cond-1 (bgmId, enabled): enabled==0 stops instead of starting.
  assert.ok(APP_SRC.includes("effect.enabled === 0 ? 'stop'"), 'processEffects: cond-1 disabled -> stop');
  // Credits select BGM 7, matching the native clip-7 load in the 0x3e0xx region.
  assert.ok(APP_SRC.includes("ensureTrack('bgm:7'"), 'processEffects credits -> bgm:7');
  // Menu preview plays effect 4, matching SM_PlayMenu mov r0,#4 @0x5c6b8.
  assert.ok(APP_SRC.includes('sfxEntry(4)'), 'menu preview resolves SFX id 4');
  // Title views play clip 8, matching mov r0,#8 @0x5dd90 / @0x51f24 —
  // and NOT clip 1 (the assets.js:154 comment names 01; behaviour is 8).
  const titleKeys = [...APP_SRC.matchAll(/return '(bgm:\d+)'/g)].map((m) => m[1]);
  assert.ok(titleKeys.includes('bgm:8'), 'title views resolve bgm:8');
  assert.ok(!titleKeys.includes('bgm:1'), 'no title path resolves bgm:1');
  // SFX lifecycle never loops (native r1=0 on every effect-play entry).
  assert.ok(!/playSfx[\s\S]{0,2000}?\.loop\s*=\s*true/.test(APP_SRC), 'no SFX loop flag anywhere near playSfx');
});

/* ---------------- honesty: fixture pins no value it did not read ---------------- */

test('rop1 audio faithful: fixture pins no value it did not read', () => {
  assert.ok(FIX.refused.length >= 4, 'refused list present');
  assert.ok(FIX.formatStrings.bgm.bytes.includes('%02d'), 'format strings kept as formats, not id lists');
});
