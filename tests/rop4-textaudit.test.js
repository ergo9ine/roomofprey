/** RoP4 text audit: every served Korean string vs the original bytes.
 *
 *  Owns ONLY this file + tests/fixtures/rop4-textaudit/. Reads (never writes):
 *  public/assets4/textbanks.json (C band, 139 banks), public/assets4/scenario.json
 *  (B band scenes + C system banks), the raw VFS dumps under
 *  .analysis/rop4/analysis/records/ via .analysis/rop4/assets/manifest.json,
 *  tests/fixtures/rop4-reachreflow/reflow.json (settled reachability), and the
 *  committed decoders src/resources/rop4/textbanks.js (decodeRoP4TextBank),
 *  src/render/rop4/markup.js (parseRoP4Markup) and src/render/rop4/dialogue.js
 *  (layoutRoP4Dialogue). No browser, no sweep, no src/ edits.
 *
 *  What each test proves (and what would be a real defect):
 *  1. CP949-fatal decode N/N: every served string's wire hex ends 00, has no
 *     interior 00, fatal-decodes to exactly the served text, is non-empty, and
 *     carries no U+FFFD. ANY failure names bank + offset and fails loudly.
 *  2. Served == committed decoder, not self-round-trip: each C string's hex is
 *     compared to a FRESH decodeRoP4TextBank run over the raw record dump, and
 *     EVERY served string (B + C, 16,701) is slice-compared against the raw
 *     record bytes at its claimed position. A port-to-itself round-trip would
 *     pass with wrong bytes; this cannot.
 *  3. Paging: multi-page (backtick) strings counted; every retained last page
 *     must be non-empty. Pack 2 lost 47 tails here — a lost tail fails.
 *  4. Boundaries: longest string named, length histogram pinned (a truncation
 *     bug makes a cliff), every string-bearing bank's last entry ends at EOF.
 *  5. Reachability: fraction of served strings in the settled purchased set
 *     (reflow C_verdictUnion: 153 scenes / 107 banks / 32 ending-scenes).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  decodeRoP4TextBank,
  cBandAssetName,
  ROP4_C_BAND_LO,
  ROP4_C_BAND_HI,
} from '../src/resources/rop4/textbanks.js';
import { parseRoP4Markup } from '../src/render/rop4/markup.js';
import { layoutRoP4Dialogue } from '../src/render/rop4/dialogue.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SERVED_TB = path.join(ROOT, 'public', 'assets4', 'textbanks.json');
const SERVED_SC = path.join(ROOT, 'public', 'assets4', 'scenario.json');
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const REFLOW = path.join(ROOT, 'tests', 'fixtures', 'rop4-reachreflow', 'reflow.json');
const TALLIES = path.join(ROOT, 'tests', 'fixtures', 'rop4-textaudit', 'tallies.json');

const tb = JSON.parse(fs.readFileSync(SERVED_TB, 'utf8'));
const sc = JSON.parse(fs.readFileSync(SERVED_SC, 'utf8'));
const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const reflow = JSON.parse(fs.readFileSync(REFLOW, 'utf8'));
const pin = JSON.parse(fs.readFileSync(TALLIES, 'utf8'));

const C_SCENES = new Set(reflow.sets.C_scenes);
const C_BANKS = new Set(reflow.sets.C_banks);

const CP949_FATAL = new TextDecoder('euc-kr', { fatal: true });
const hexToBytes = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));

/** Every served string as {label, assetId, kind, id, position, len, hex, text}. */
function allServed() {
  const out = [];
  for (const s of sc.scenes) {
    for (const e of s.strings.entries) {
      out.push({
        label: `s${s.id} e${e.id}`, assetId: s.assetId, kind: 'scene', id: s.id,
        position: e.position, len: e.byteLength, hex: e.hex, text: e.text,
      });
    }
  }
  for (const b of tb.banks) {
    for (const e of b.strings.entries) {
      out.push({
        label: `df${b.assetId} e${e.id}`, assetId: b.assetId, kind: 'bank', id: b.assetId,
        position: e.position, len: e.length, hex: e.hex, text: e.text,
      });
    }
  }
  return out;
}

function readRaw(assetId) {
  const name = `df${assetId}_0`;
  const rec = byName.get(name);
  assert.ok(rec, `${name} absent from manifest although the corpus is declared present`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `${name} dump absent although the corpus is declared present`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name}: dump size matches manifest`);
  return bytes;
}

/* ---------- 1. CP949-fatal decode across every served string ---------- */

test('rop4 textaudit: 16,701/16,701 served strings decode CP949-fatal to non-empty Korean', () => {
  const served = allServed();
  assert.equal(served.length, pin.totalStrings, 'served string census B+C');
  const failures = [];
  let empty = 0;
  for (const e of served) {
    const wire = hexToBytes(e.hex);
    if (wire.length < 1 || wire[wire.length - 1] !== 0x00) {
      failures.push(`${e.label}@${e.position}: missing NUL terminator`);
      continue;
    }
    let interior = false;
    for (let i = 0; i < wire.length - 1; i += 1) {
      if (wire[i] === 0x00) { interior = true; break; }
    }
    if (interior) { failures.push(`${e.label}@${e.position}: interior NUL`); continue; }
    const body = wire.subarray(0, wire.length - 1);
    if (body.length === 0) { empty += 1; failures.push(`${e.label}@${e.position}: empty body`); continue; }
    let decoded;
    try {
      decoded = CP949_FATAL.decode(body);
    } catch (err) {
      failures.push(`${e.label}@${e.position}: CP949-fatal threw (${err.message})`);
      continue;
    }
    if (decoded.length === 0) { empty += 1; failures.push(`${e.label}@${e.position}: decodes empty`); continue; }
    if (decoded.includes('�')) { failures.push(`${e.label}@${e.position}: replacement char`); continue; }
    // The port must render the ORIGINAL words: served text == decode of served bytes.
    if (decoded !== e.text) { failures.push(`${e.label}@${e.position}: served text differs from decode`); continue; }
  }
  assert.deepEqual(failures, [], 'no decode failure (bank + offset named above)');
  assert.equal(empty, pin.decodeEmpty, 'no empty decodes');
});

/* ---------- 2. served bytes hex-identical to the committed decoder ---------- */

test('rop4 textaudit: 4,420/4,420 C strings hex-identical to fresh decodeRoP4TextBank over raw dumps', () => {
  const sysByAsset = new Map(sc.systemBanks.map((s) => [s.assetId, s]));
  let n = 0;
  const mism = [];
  for (let assetId = ROP4_C_BAND_LO; assetId <= ROP4_C_BAND_HI; assetId += 1) {
    const fresh = decodeRoP4TextBank(readRaw(assetId), assetId);
    const served = tb.banks.find((b) => b.assetId === assetId);
    assert.ok(served, `served bank df${assetId} present`);
    assert.equal(served.strings.count, fresh.strings.count, `df${assetId} string count`);
    const sys = sysByAsset.get(assetId);
    assert.ok(sys, `scenario sys bank df${assetId} present`);
    for (let i = 0; i < served.strings.entries.length; i += 1) {
      n += 1;
      const e = served.strings.entries[i];
      const f = fresh.strings.entries[i];
      const se = sys.strings.entries[i];
      if (e.hex !== f.hex || e.text !== f.text) mism.push(`df${assetId} e${i}: textbanks.json != fresh decoder`);
      if (e.hex !== se.hex || e.text !== se.text) mism.push(`df${assetId} e${i}: textbanks.json != scenario.json sys`);
      if (e.position !== f.position || e.length !== f.length) mism.push(`df${assetId} e${i}: offset drift`);
    }
  }
  assert.equal(n, pin.bandC, 'C-band string census');
  assert.deepEqual(mism, [], 'served C bytes are the decoder output, byte for byte');
});

test('rop4 textaudit: 16,701/16,701 served strings slice-identical to raw record bytes at claimed offsets', () => {
  const served = allServed();
  const cache = new Map();
  const rawOf = (assetId) => {
    if (!cache.has(assetId)) cache.set(assetId, readRaw(assetId));
    return cache.get(assetId);
  };
  // Served bank byteLength must equal the source record size (no truncation at edges).
  for (const s of sc.scenes) {
    assert.equal(s.byteLength, rawOf(s.assetId).length, `scene ${s.id} byteLength == record size`);
  }
  for (const b of tb.banks) {
    assert.equal(b.byteLength, rawOf(b.assetId).length, `df${b.assetId} byteLength == record size`);
  }
  const mism = [];
  for (const e of served) {
    const raw = rawOf(e.assetId);
    const slice = raw.subarray(e.position, e.position + e.len);
    if (slice.length !== e.len || Buffer.from(slice).toString('hex') !== e.hex) {
      mism.push(`${e.label}@${e.position}: served hex is not the source bytes`);
    }
  }
  assert.equal(served.length, pin.totalStrings, 'served census');
  assert.deepEqual(mism, [], 'every served string is the source bytes, not a re-authored copy');
});

/* ---------- 3. markup + paging: multi-page count, last page non-empty ---------- */

test('rop4 textaudit: 1,839 multi-page strings, 3 known markup edges, last page non-empty', () => {
  const served = allServed();
  let multi = 0;
  let multiReach = 0;
  const fails = [];
  const emptyLast = [];
  for (const e of served) {
    const wire = hexToBytes(e.hex);
    const body = wire.subarray(0, wire.length - 1);
    let segs;
    try {
      segs = parseRoP4Markup(body, e.label);
    } catch (err) {
      fails.push(`${e.label}:${err.message}`);
      continue;
    }
    const lay = layoutRoP4Dialogue(segs, e.label);
    if (lay.stats.pauseCount > 0) {
      multi += 1;
      const reach = e.kind === 'scene' ? C_SCENES.has(e.id) : C_BANKS.has(e.id);
      if (reach) multiReach += 1;
      // Tap order is page order: every page before the last was advanced past,
      // so the last page must exist and carry content (pack 2 lost 47 tails here).
      const last = lay.pages[lay.pages.length - 1];
      assert.ok(last, `${e.label}: last page exists`);
      if (last.empty) emptyLast.push(e.label);
    } else {
      const last = lay.pages[lay.pages.length - 1];
      if (last && last.empty) emptyLast.push(e.label);
    }
  }
  assert.equal(multi, pin.multipage, 'multi-page string count');
  assert.equal(multiReach, pin.multipageReachable, 'multi-page strings in reachable banks/scenes');
  assert.equal(multi - multiReach, pin.multipageUnreachable, 'multi-page strings outside reachability');
  const edgeLabels = fails.map((f) => f.split(':')[0]).sort();
  assert.deepEqual(edgeLabels, [...pin.markupExclusions].sort(), 'only the 3 known # edges refuse the strict parser');
  assert.deepEqual(emptyLast.sort(), [...pin.emptyLastPage].sort(), 'only s157 e49 (color-only, unreachable scene) keeps an empty last page');
});

/* ---------- 4. boundaries: longest, distribution, last-entry-at-EOF ---------- */

test('rop4 textaudit: longest string named, length distribution has no cliff, banks end at EOF', () => {
  const served = allServed();
  let longest = { n: -1, label: '' };
  const buckets = { '2-16': 0, '17-32': 0, '33-64': 0, '65-128': 0, '129+': 0 };
  for (const e of served) {
    if (e.len > longest.n) longest = { n: e.len, label: e.label };
    const k = e.len <= 16 ? '2-16' : e.len <= 32 ? '17-32' : e.len <= 64 ? '33-64' : e.len <= 128 ? '65-128' : '129+';
    buckets[k] += 1;
  }
  assert.equal(longest.n, pin.longestWire, 'longest wire length');
  assert.equal(longest.label, pin.longestLabel, 'longest string identity');
  // No cliff: every bucket populated, mass in the middle (a truncation bug
  // empties the top bucket and piles the floor bucket).
  for (const [k, v] of Object.entries(buckets)) assert.ok(v > 0, `bucket ${k} populated (${v})`);
  assert.ok(buckets['33-64'] > buckets['65-128'] && buckets['65-128'] > buckets['129+'], 'smooth tail, no cliff');
  // Last string of every string-bearing bank ends exactly at EOF.
  let okB = 0; let totB = 0;
  for (const s of sc.scenes) {
    const last = s.strings.entries[s.strings.entries.length - 1];
    if (!last) continue;
    totB += 1;
    if (last.position + last.byteLength === s.byteLength) okB += 1;
  }
  let okC = 0; let totC = 0;
  for (const b of tb.banks) {
    const last = b.strings.entries[b.strings.entries.length - 1];
    if (!last) continue;
    totC += 1;
    if (last.position + last.length === b.byteLength) okC += 1;
  }
  assert.equal(`${okB}/${totB}`, pin.lastAtEofB, 'B banks end at EOF');
  assert.equal(`${okC}/${totC}`, pin.lastAtEofC, 'C banks end at EOF');
  assert.deepEqual(sc.scenes.filter((s) => s.strings.count === 0).map((s) => s.id), pin.zeroStringScenes, 'only scenes 168-171 carry no text');
});

/* ---------- 5. reachability: what fraction of served text is playable ---------- */

test('rop4 textaudit: 15,486/16,701 served strings reachable in play (purchased)', () => {
  const served = allServed();
  let reachB = 0; let totB = 0; let reachC = 0; let totC = 0;
  for (const e of served) {
    if (e.kind === 'scene') {
      totB += 1;
      if (C_SCENES.has(e.id)) reachB += 1;
    } else {
      totC += 1;
      if (C_BANKS.has(e.id)) reachC += 1;
    }
  }
  assert.equal(totB, pin.bandB, 'B census');
  assert.equal(totC, pin.bandC, 'C census');
  assert.equal(reachB, pin.reachableB, 'reachable B strings');
  assert.equal(reachC, pin.reachableC, 'reachable C strings');
  assert.equal(reachB + reachC, pin.reachableStrings, 'reachable total');
  assert.equal(reflow.closures.C_verdictUnion.endingsHit, 32, '32 ending-scenes in the purchased set');
});
