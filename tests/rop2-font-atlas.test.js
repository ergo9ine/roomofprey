/** RoP2 SERVED glyph-atlas oracles — independent of the composition formula.
 *
 * These read the served `public/assets2/font-glyphs.json` directly (the exact
 * artifact src/game/rop2/boot.js feeds createBitmapFont), so a stale staged
 * atlas or a rotated row byte order can never pass them:
 *   (a) geometry: all 2350 syllable cells non-empty, no ink beyond the native
 *       Korean advance window (columns 11..15 of any row must be 0 — the
 *       unnormalized (right,left) HFK rows put ink there for EVERY cell);
 *   (b) content: a fixed syllable set equals the RoP1 served glyph
 *       bit-for-bit (t/HFE==t/RFTE and t/HIT==t/RFTT are byte-identical and
 *       these glyphs are unchanged in RoP2 — the native blit @0x55d4c/@0x55d9c
 *       proves HFK rows are RFTK rows byte-swapped, so after normalization
 *       RoP1/RoP2 agree wherever the component cells agree);
 *   (c) staleness: `source.extractorVersion` + `source.inputsSha256` match
 *       values recomputed from the raw extraction records, and the full
 *       koreanBytes recomposition matches the served bytes exactly; the raw
 *       (unnormalized) recomposition must NOT match (negative control — the
 *       pre-fix atlas fails this file's own guards).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { composeKoreanGlyphBytes, createBitmapFont, ksIndexForPair, KS_COUNT, KS_LEAD_MIN, KS_LEAD_MAX, KS_TRAIL_MIN, KS_TRAIL_MAX } from '../src/render/font.js';
import { isRoP2GlyphPayload, rop2NormalizeHfkRows, ROP2_GLYPHS_EXTRACTOR_VERSION, HFK_CELL_BYTES } from '../src/render/rop2/font.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R2REC = path.join(ROOT, '.analysis', 'rop2', 'analysis', 'records');
const A2 = path.join(ROOT, 'public', 'assets2');
const R1FONT = path.join(ROOT, 'public', 'assets', 'font.json');
const PAYLOAD = path.join(A2, 'font-glyphs.json');

const readRec = (dir, idx) => {
  const pfx = String(idx).padStart(4, '0');
  const f = fs.readdirSync(dir).find((x) => x.startsWith(`${pfx}-`));
  return f ? new Uint8Array(fs.readFileSync(path.join(dir, f))) : null;
};
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
const stripHnf = (bytes) => bytes.subarray(bytes[3] === 0x00 ? 9 : 6);
// Input records for the served atlas (extraction dump): without them this is
// a genuinely unstaged dev checkout and a skip stays legitimate.
const have = exists(R2REC) && exists(R1FONT) && !!readRec(R2REC, 1098) && !!readRec(R2REC, 1100);
// HONESTY pass (item 7a): when the environment DECLARES the pack should
// exist (the .analysis/rop2/assets corpus stage-rop2-pack.mjs consumes is
// present), a missing public/assets2/font-glyphs.json is a FAILURE, never a
// silent { skip } CI can pass over. Only the no-corpus dev checkout skips.
const PAYLOAD_STAGED = exists(PAYLOAD);
const PACK_EXPECTED = exists(path.join(ROOT, '.analysis', 'rop2', 'assets'));
function assertPackStaged() {
  assert.ok(PAYLOAD_STAGED,
    'public/assets2/font-glyphs.json is missing although this environment declares the RoP2 pack should exist '
    + '(.analysis/rop2/assets source corpus present). Silently skipping the served-atlas oracles is forbidden: '
    + 'run scripts/stage-rop2-pack.mjs (exit 2 = missing source corpus, 0 = staged) and re-run.');
}
// Legitimate dev skip ONLY when neither the extraction records nor the
// declared pack (source corpus + staged payload) are present at all.
const DEV_SKIP = !have || (!PACK_EXPECTED && !PAYLOAD_STAGED);

const payload = () => JSON.parse(fs.readFileSync(PAYLOAD, 'utf8'));

test('rop2 served atlas geometry: 2350 syllable cells, non-empty, no ink beyond column 10', { skip: DEV_SKIP }, () => {
  assertPackStaged();
  const p = payload();
  assert.ok(isRoP2GlyphPayload(p), 'served atlas has the payload shape');
  assert.equal(p.pack, 2, 'served atlas is pack 2');
  const k = Uint8Array.from(p.koreanBytes);
  let empty = 0;
  let inkBeyondAdvance = 0;
  const badIdx = [];
  for (let i = 0; i < KS_COUNT; i++) {
    let hasInk = false;
    for (let r = 0; r < 11; r++) {
      const hi = k[i * HFK_CELL_BYTES + r * 2];
      const lo = k[i * HFK_CELL_BYTES + r * 2 + 1];
      if ((hi | lo) !== 0) hasInk = true;
      if (lo & 0x1f) { inkBeyondAdvance++; badIdx.push(p.unicodeKeys[i]); break; }
    }
    if (!hasInk) empty++;
  }
  assert.equal(empty, 0, 'every syllable cell carries ink');
  assert.equal(inkBeyondAdvance, 0, `no cell has ink in columns 11..15 (offenders: ${badIdx.slice(0, 8).join(' ')})`);
});

test('rop2 served atlas content: 테 이 블 위 에 동 가 나 다 라 equal the RoP1 served glyphs bit-for-bit', { skip: DEV_SKIP }, () => {
  assertPackStaged();
  const f2 = createBitmapFont(payload());
  const f1 = createBitmapFont(JSON.parse(fs.readFileSync(R1FONT, 'utf8')));
  for (const ch of ['테', '이', '블', '위', '에', '동', '가', '나', '다', '라']) {
    const g2 = f2.glyphForChar(ch);
    const g1 = f1.glyphForChar(ch);
    assert.equal(g2.kind, 'korean', `${ch} present in the RoP2 atlas`);
    assert.deepEqual([...g2.bytes], [...g1.bytes], `RoP2 served glyph ${ch} equals the RoP1 glyph after row normalization`);
  }
});

test('rop2 served atlas staleness: source hash + extractor version match the raw records and full recomposition', { skip: DEV_SKIP }, () => {
  assertPackStaged();
  const p = payload();
  const hfk = readRec(R2REC, 1100);
  const hit = readRec(R2REC, 1101);
  const hct = readRec(R2REC, 1098);
  const t844 = readRec(R2REC, 1102);
  assert.ok(hfk && hit && hct && t844, 'raw HNF records present');
  assert.equal(p.source?.extractorVersion, ROP2_GLYPHS_EXTRACTOR_VERSION, 'extractor version stamped');
  const inputs = new Uint8Array(hfk.length + hit.length + hct.length + t844.length);
  let o = 0;
  for (const r of [hfk, hit, hct, t844]) { inputs.set(r, o); o += r.length; }
  assert.equal(p.source?.inputsSha256, createHash('sha256').update(inputs).digest('hex'),
    'inputsSha256 matches the raw t/HFK||t/HIT||t/HCT||t/T844 records (stale staged atlas fails here)');
  const C = new Uint8Array([...hct, ...t844]);
  const K2 = rop2NormalizeHfkRows(stripHnf(hfk));
  const K2raw = stripHnf(hfk);
  const served = Uint8Array.from(p.koreanBytes);
  let mismatch = 0;
  let rawMatches = 0;
  for (let lead = KS_LEAD_MIN; lead <= KS_LEAD_MAX; lead++) for (let trail = KS_TRAIL_MIN; trail <= KS_TRAIL_MAX; trail++) {
    const idx = ksIndexForPair(lead, trail);
    const native = composeKoreanGlyphBytes(C, K2, hit, idx);
    const stale = composeKoreanGlyphBytes(C, K2raw, hit, idx);
    for (let b = 0; b < HFK_CELL_BYTES; b++) {
      if (served[idx * HFK_CELL_BYTES + b] !== native[b]) { mismatch++; break; }
    }
    let same = true;
    for (let b = 0; b < HFK_CELL_BYTES; b++) if (served[idx * HFK_CELL_BYTES + b] !== stale[b]) { same = false; break; }
    if (same) rawMatches++;
  }
  assert.equal(mismatch, 0, 'every served syllable cell equals the normalized native recomposition');
  assert.equal(rawMatches, 0, 'negative control: the unnormalized (pre-fix) composition matches NO served cell');
});
