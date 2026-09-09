/** GAME-PACK 4 (RoP4) dialogue text markup: control-byte census + segment grammar.
 *
 *  Pack 4's text pipeline was decoded end to end except this layer: the B/C
 *  text banks park byte-exact NUL-terminated CP949 (`src/resources/rop4/
 *  textbanks.js`, `tests/rop4-textbanks.test.js`), but every string carries
 *  control bytes the port never decoded (scene-grammar.md unknown #6).
 *
 *  Guest authority: `libroomofprey4.arm32` EFont classifier family —
 *  `IsEscape @0x7bcac` ({;, &, |, $, {, }}), `IsPauseChar @0x7bcec` (backtick),
 *  `IsLookChar @0x7bcfc` (#), `IsSpeedChar @0x7bd0c` (>), `IsOutLineChar
 *  @0x7bd1c` (_) — consumed on the LIVE draw path by `EFont::DrawSDKString
 *  @0x7c6d8` (via `GetColorByColorChar @0x7bd34` + the 5-word RGB table at
 *  fileoff 0xe6ae8) and measured by `GetByteLenPrintable @0x7c22c` /
 *  `GetNextLenEvent @0x7c0c0`. `[`/`]` are NOT classified: literal label
 *  brackets (221/221 paired, every `]` followed by `&`).
 *
 *  Covers: (a) 16,701-chunk census pins (B 12,281 + C 4,420) against
 *  `tests/fixtures/rop4-scenario/scenario.json`, cross-checked to
 *  `public/assets4/textbanks.json`; (b) structural grammar rules (pairing,
 *  digit args, no C0 controls); (c) a reference segment parser with five
 *  byte-exact spot checks (Korean dialogue, look/pause, multi-page tutorial,
 *  hint header, speed events); (d) the classifier/palette/advance constants.
 *
 *  Owns ONLY this file + `tests/fixtures/rop4-markup/`. Reads the scenario
 *  fixture, the served textbanks bundle, and raw guest addresses (cited, not
 *  imported). Never touches `src/`, never renders pixels: asserts on
 *  codepoints, counts, and segment lists only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const TB_BUNDLE = path.join(ROOT, 'public', 'assets4', 'textbanks.json');
const CENSUS_FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-markup', 'census.json');
const SPOTS_FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-markup', 'spots.json');

/* ---------------- classifier constants (guest-pinned) ----------------
 * IsEscape @0x7bcac: cmp #0x3b@0x7bcac, #0x26@0x7bcb4, #0x7c@0x7bcbc,
 *   #0x24@0x7bcc4, #0x7b@0x7bccc, #0x7d@0x7bcd4.
 * IsPauseChar @0x7bcec / IsLookChar @0x7bcfc / IsSpeedChar @0x7bd0c /
 *   IsOutLineChar @0x7bd1c: single-cmp functions (see header).
 * GetColorByColorChar @0x7bd34: 0x26->0, 0x7c->1, 0x24->2, 0x7b->3,
 *   0x7d->4 (fallthrough @0x7bd78), else -1 (@0x7bd70 mvn).
 * Palette: 5 u32 RGB words at fileoff 0xe6ae8 (vaddr 0xe72e8).
 * `;` newline: GetByteLenPrintable cmp #0x3b @0x7c2dc (line++ @0x7c2e0);
 *   DrawSDKString @0x7cd78/@0x7cbb0/@0x7ca38/@0x7ce18 (-> newline @0x7d048).
 * backtick: DrawSDKString cmp #0x60 @0x7cd1c -> consume @0x7c97c (r4+=1,
 *   zero-width); GetNextLenEvent @0x7c180 -> skip @0x7c164.
 * `>`: DrawSDKString cmp #0x3e @0x7cd24 (cursor +2); value = next unit
 *   minus 0x30 -> SetTextSpeed @0x7e6f4 (@0x7cccc-0x7ccfc).
 * `_`: IsOutLineChar @0x7cf7c -> next unit minus 0x30 ->
 *   SetOutColorType @0x7c068, cursor +2 (@0x7cf88-0x7cfac).
 * `#`: IsLookChar @0x7ccac/@0x7cd38; next unit cmp 0x31 ('1') -> +3 else
 *   +4 (@0x7cd54 / GetNextLenEvent @0x7c204); `#1D`: unit[r4+2] minus 0x30
 *   -> SetTalkerMotion @0x7ddfc (@0x7d0b4-0x7d0ec); 3-digit: unit[r4+3]
 *   minus 0x26 -> SetTalkerMotion (@0x7ce78-0x7ceb0).
 */
export const ROP4_MARKUP_ESCAPES = Object.freeze([';', '&', '|', '$', '{', '}']);
export const ROP4_MARKUP_PAUSE = '`';
export const ROP4_MARKUP_LOOK = '#';
export const ROP4_MARKUP_SPEED = '>';
export const ROP4_MARKUP_OUTLINE = '_';
export const ROP4_MARKUP_CONTROL_SET = Object.freeze(
  [...ROP4_MARKUP_ESCAPES, ROP4_MARKUP_PAUSE, ROP4_MARKUP_LOOK, ROP4_MARKUP_SPEED, ROP4_MARKUP_OUTLINE],
);
export const ROP4_MARKUP_COLOR_INDEX = Object.freeze({ '&': 0, '|': 1, $: 2, '{': 3, '}': 4 });
export const ROP4_MARKUP_PALETTE = Object.freeze(['#FFFFFF', '#AB5636', '#A32D24', '#D78330', '#C69F59']);
/** Advance rule (SDKString u16 units): escape/pause/newline/color = +1. */
export const ROP4_MARKUP_ADVANCE = Object.freeze({ escape: 1, pause: 1, speed: 2, outline: 2, look2: 3, look3: 4 });

const CP949 = new TextDecoder('euc-kr', { fatal: true });

function loadCorpus() {
  const d = JSON.parse(fs.readFileSync(SCENARIO, 'utf8'));
  assert.equal(d.format, 'roomofprey4-scene-audit-v1');
  const out = [];
  for (const x of d.scenes) for (const e of x.strings.entries) out.push({ assetId: x.assetId, band: 'B', id: e.id, hex: e.hex });
  for (const x of d.systemBanks) for (const e of x.strings.entries) out.push({ assetId: x.assetId, band: 'C', id: e.id, hex: e.hex });
  return out;
}

/** Split a wire chunk (hex incl. NUL) into CP949 units: ascii | double | controls. */
function unitsOfDevice(hex, what) {
  const wire = Buffer.from(hex, 'hex');
  assert.equal(wire[wire.length - 1], 0x00, `${what} NUL-terminated`);
  const body = wire.subarray(0, wire.length - 1);
  const units = [];
  let i = 0;
  while (i < body.length) {
    const b = body[i];
    if (b >= 0x81 && b <= 0xfe && i + 1 < body.length) {
      const t = body[i + 1];
      if ((t >= 0x41 && t <= 0x5a) || (t >= 0x61 && t <= 0x7a) || (t >= 0x81 && t <= 0xfe)) {
        units.push({ kind: 'wide', bytes: [b, t] });
        i += 2;
        continue;
      }
    }
    if (b < 0x20) throw new Error(`rop4 markup: ${what} carries C0 control 0x${b.toString(16)}`);
    units.push({ kind: 'narrow', byte: b, char: String.fromCharCode(b) });
    i += 1;
  }
  return units;
}

/**
 * Reference segment parse of one wire chunk. Returns frozen segments:
 * {t:'text',s} | {t:'nl'} | {t:'color',color} | {t:'pause'} |
 * {t:'look',n,raw} | {t:'speed',n} | {t:'outline',n}.
 * Throws on the two known malformed edges (trailing `#`, `#*`) and on any
 * non-digit event argument — fail-closed, never a partial list.
 */
export function parseRoP4Markup(hex, what = 'chunk') {
  const units = unitsOfDevice(hex, what);
  const narrow = (k) => (units[k] && units[k].kind === 'narrow' ? units[k].char : null);
  const segs = [];
  let text = '';
  const flush = () => { if (text) { segs.push({ t: 'text', s: text }); text = ''; } };
  let k = 0;
  while (k < units.length) {
    const u = units[k];
    if (u.kind === 'wide') { text += CP949.decode(Buffer.from(u.bytes)); k += 1; continue; }
    const c = u.char;
    if (c === ';') { flush(); segs.push({ t: 'nl' }); k += 1; continue; }
    if (c in ROP4_MARKUP_COLOR_INDEX) { flush(); segs.push({ t: 'color', color: ROP4_MARKUP_COLOR_INDEX[c] }); k += 1; continue; }
    if (c === '`') { flush(); segs.push({ t: 'pause' }); k += 1; continue; }
    if (c === '>') {
      const d = narrow(k + 1);
      if (d === null || d < '0' || d > '9') throw new Error(`rop4 markup: ${what} bad speed arg`);
      flush(); segs.push({ t: 'speed', n: d.charCodeAt(0) - 0x30 }); k += 2; continue;
    }
    if (c === '_') {
      const d = narrow(k + 1);
      if (d === null || d < '0' || d > '9') throw new Error(`rop4 markup: ${what} bad outline arg`);
      flush(); segs.push({ t: 'outline', n: d.charCodeAt(0) - 0x30 }); k += 2; continue;
    }
    if (c === '#') {
      const d1 = narrow(k + 1);
      if (d1 === null || d1 < '0' || d1 > '9') throw new Error(`rop4 markup: ${what} bad look arg`);
      if (d1 === '1') {
        const d2 = narrow(k + 2);
        if (d2 === null || d2 < '0' || d2 > '9') throw new Error(`rop4 markup: ${what} truncated #1X`);
        flush(); segs.push({ t: 'look', n: 10 + (d2.charCodeAt(0) - 0x30), raw: `#1${d2}` }); k += 3; continue;
      }
      const d2 = narrow(k + 2);
      const d3 = narrow(k + 3);
      if (d2 === null || d2 < '0' || d2 > '9' || d3 === null || d3 < '0' || d3 > '9') {
        throw new Error(`rop4 markup: ${what} truncated 3-digit look`);
      }
      flush();
      segs.push({ t: 'look', n: 100 * (d1.charCodeAt(0) - 0x30) + 10 * (d2.charCodeAt(0) - 0x30) + (d3.charCodeAt(0) - 0x30), raw: `#${d1}${d2}${d3}` });
      k += 4;
      continue;
    }
    text += c;
    k += 1;
  }
  flush();
  return Object.freeze(segs.map((s) => Object.freeze(s)));
}

/* ------------------- (a) census pins: 16,701 chunks ------------------- */

test('rop4 markup census: 16,701 chunks (B 12,281 + C 4,420), bundle agrees', () => {
  const corpus = loadCorpus();
  assert.equal(corpus.length, 16701, 'every B+C text chunk counted, none skipped');
  assert.equal(corpus.filter((e) => e.band === 'B').length, 12281, 'B-band scene text');
  assert.equal(corpus.filter((e) => e.band === 'C').length, 4420, 'C-band system text');
  const served = JSON.parse(fs.readFileSync(TB_BUNDLE, 'utf8'));
  assert.equal(served.counts.strings, 4420, 'committed bundle C count agrees — no drift');
  const cHex = new Map();
  for (const b of served.banks) for (const e of b.strings.entries) cHex.set(`${b.id}:${e.id}`, e.hex);
  for (const e of corpus.filter((x) => x.band === 'C')) {
    assert.equal(e.hex, cHex.get(`${e.assetId}:${e.id}`), `df${e.assetId} e${e.id} == bundle wire bytes`);
  }
  const fix = JSON.parse(fs.readFileSync(CENSUS_FIX, 'utf8'));
  assert.deepEqual(fix.band, { B: 12281, C: 4420, total: 16701 });
});

test('rop4 markup census: per-byte occurrence and chunk counts', () => {
  const corpus = loadCorpus();
  const occ = new Map();
  const inChunks = new Map();
  for (const e of corpus) {
    const units = unitsOfDevice(e.hex, `df${e.assetId} e${e.id}`);
    const seen = new Set();
    for (const u of units) {
      if (u.kind !== 'narrow') continue;
      const key = `0x${u.byte.toString(16).padStart(2, '0')}`;
      occ.set(key, (occ.get(key) ?? 0) + 1);
      seen.add(key);
    }
    for (const key of seen) inChunks.set(key, (inChunks.get(key) ?? 0) + 1);
  }
  const want = {
    '0x26': [12577, 9707], '0x3b': [2080, 1783], '0x7c': [128, 124], '0x24': [113, 113],
    '0x7b': [4941, 4384], '0x7d': [8993, 7402], '0x60': [1911, 1839], '0x23': [873, 788],
    '0x3e': [49, 34], '0x5f': [0, 0], '0x5b': [221, 221], '0x5d': [221, 221],
  };
  for (const [byte, [o, c]] of Object.entries(want)) {
    assert.equal(occ.get(byte) ?? 0, o, `${byte} occurrences`);
    assert.equal(inChunks.get(byte) ?? 0, c, `${byte} chunks`);
  }
  // No C0 controls anywhere (unitsOfDevice throws on 0x01-0x1F); Abstract the
  // guarantee: every narrow byte is >= 0x20 (interior NUL already excluded).
  for (const e of corpus) {
    const wire = Buffer.from(e.hex, 'hex');
    for (let i = 0; i < wire.length - 1; i += 1) assert.ok(wire[i] !== 0x00, 'no interior NUL');
  }
});

/* ------------------- (b) structural grammar rules ------------------- */

test('rop4 markup grammar: brackets pair, ] always closes to &, |/$ are color heads', () => {
  const corpus = loadCorpus();
  const textOf = (e) => CP949.decode(Buffer.from(e.hex, 'hex').subarray(0, -1));
  let unpaired = 0;
  let rsqbNotAmp = 0;
  const pipePos = { initial: 0, afterSemi: 0, afterAmp: 0, other: 0 };
  const dollarWords = new Map();
  for (const e of corpus) {
    const t = textOf(e);
    if ((t.match(/\[/g) ?? []).length !== (t.match(/\]/g) ?? []).length) unpaired += 1;
    for (let i = 0; i < t.length; i += 1) {
      if (t[i] === ']' && t[i + 1] !== '&') rsqbNotAmp += 1;
      if (t[i] === '|') {
        if (i === 0) pipePos.initial += 1;
        else if (t[i - 1] === ';') pipePos.afterSemi += 1;
        else if (t[i - 1] === '&') pipePos.afterAmp += 1;
        else pipePos.other += 1;
      }
      if (t[i] === '$') {
        const m = /^[$][A-Za-z]*/.exec(t.slice(i));
        dollarWords.set(m[0], (dollarWords.get(m[0]) ?? 0) + 1);
      }
    }
  }
  assert.equal(unpaired, 0, 'every [ has its ] in-string');
  assert.equal(rsqbNotAmp, 0, 'every ] is followed by & (color reset)');
  assert.deepEqual(pipePos, { initial: 90, afterSemi: 34, afterAmp: 4, other: 0 }, 'all 128 | placed');
  assert.equal(dollarWords.get('$IMPRISON'), 53);
  assert.equal(dollarWords.get('$CAST'), 2);
  assert.equal(dollarWords.get('$ALL'), 1);
});

test('rop4 markup grammar: > takes one digit; # takes digits (3 known edges)', () => {
  const corpus = loadCorpus();
  const textOf = (e) => CP949.decode(Buffer.from(e.hex, 'hex').subarray(0, -1));
  const gtDigits = { 0: 0, 1: 0, 2: 0 };
  let gtBad = 0;
  let hashDigit2 = 0;
  let hashDigit3 = 0;
  const hashEdges = [];
  for (const e of corpus) {
    const t = textOf(e);
    for (let i = 0; i < t.length; i += 1) {
      if (t[i] === '>') {
        const d = t[i + 1];
        if (d >= '0' && d <= '9' && '012'.includes(d)) gtDigits[Number(d)] += 1;
        else gtBad += 1;
      }
      if (t[i] === '#') {
        const m = /^#([0-9]+)/.exec(t.slice(i));
        if (!m) { hashEdges.push(`df${e.assetId} e${e.id}`); continue; }
        if (m[1].length === 2) hashDigit2 += 1;
        else if (m[1].length === 3) hashDigit3 += 1;
        else hashEdges.push(`df${e.assetId} e${e.id}#${m[1]}`);
      }
    }
  }
  assert.equal(gtBad, 0, 'every > takes a digit');
  assert.deepEqual(gtDigits, { 0: 13, 1: 6, 2: 30 }, 'speed values are only 0/1/2');
  assert.equal(hashDigit2, 816, '2-digit looks');
  assert.equal(hashDigit3, 54, '3-digit looks');
  assert.deepEqual(hashEdges.sort(), ['df197 e18', 'df197 e21', 'df215 e13#0'], 'the only 3 # edges, named');
});

/* ------------------- (c) byte-exact spot checks ------------------- */

test('rop4 markup spots: raw hex matches the corpus, segments match the grammar', () => {
  const corpus = loadCorpus();
  const byKey = new Map(corpus.map((e) => [`${e.assetId}:${e.id}`, e]));
  const spots = JSON.parse(fs.readFileSync(SPOTS_FIX, 'utf8')).spots;
  assert.ok(spots.length >= 5, 'at least five spot vectors');
  let korean = 0;
  let multipage = 0;
  for (const s of spots) {
    const e = byKey.get(`${s.assetId}:${s.entryId}`);
    assert.ok(e, `df${s.assetId} e${s.entryId} exists in the corpus`);
    assert.equal(e.hex, s.hex, `df${s.assetId} e${s.entryId} raw hex == fixture`);
    const body = Buffer.from(e.hex, 'hex').subarray(0, -1);
    assert.equal(CP949.decode(body), s.text, `df${s.assetId} e${s.entryId} strict CP949 text`);
    assert.deepEqual(parseRoP4Markup(e.hex, `df${s.assetId} e${s.entryId}`), s.segments, `df${s.assetId} e${s.entryId} segments`);
    if (/[가-힣]/.test(s.text)) korean += 1;
    if ((s.segments.filter((g) => g.t === 'pause') ?? []).length >= 2) multipage += 1;
  }
  assert.ok(korean >= 1, `at least one Korean spot (${korean})`);
  assert.ok(multipage >= 1, `at least one multi-page spot (${multipage})`);
});

test('rop4 markup spots: the three malformed # edges fail closed, never partial', () => {
  const corpus = loadCorpus();
  const byKey = new Map(corpus.map((e) => [`${e.assetId}:${e.id}`, e]));
  assert.throws(() => parseRoP4Markup(byKey.get('197:18').hex, 'df197 e18'), /bad look arg/, 'trailing # throws');
  assert.throws(() => parseRoP4Markup(byKey.get('197:21').hex, 'df197 e21'), /bad look arg/, '#* throws');
  assert.throws(() => parseRoP4Markup(byKey.get('215:13').hex, 'df215 e13'), /truncated 3-digit look/, '#0.. throws');
  // Full-corpus gate: everything else parses with zero residue/UNKNOWN.
  const skip = new Set(['197:18', '197:21', '215:13']);
  let parsed = 0;
  for (const e of corpus) {
    if (skip.has(`${e.assetId}:${e.id}`)) continue;
    parseRoP4Markup(e.hex, `df${e.assetId} e${e.id}`);
    parsed += 1;
  }
  assert.equal(parsed, 16698, '16,698/16,701 parse clean; the 3 edges are the only exclusions');
});

/* ------------------- (d) classifier constants ------------------- */

test('rop4 markup classifiers: control set, palette, and advance rules', () => {
  assert.deepEqual([...ROP4_MARKUP_CONTROL_SET].sort(), ['#', '$', '&', ';', '>', '_', '`', '{', '|', '}'].sort());
  assert.deepEqual(ROP4_MARKUP_COLOR_INDEX, { '&': 0, '|': 1, $: 2, '{': 3, '}': 4 });
  assert.deepEqual([...ROP4_MARKUP_PALETTE], ['#FFFFFF', '#AB5636', '#A32D24', '#D78330', '#C69F59']);
  assert.deepEqual(ROP4_MARKUP_ADVANCE, { escape: 1, pause: 1, speed: 2, outline: 2, look2: 3, look3: 4 });
  // Palette cross-check against the fixture census bundle.
  const fix = JSON.parse(fs.readFileSync(CENSUS_FIX, 'utf8'));
  assert.deepEqual(fix.palette.map((p) => p.rgb), [...ROP4_MARKUP_PALETTE]);
  assert.deepEqual(fix.palette.map((p) => p.index), [0, 1, 2, 3, 4]);
});

/* ------------------- (e) src/render/rop4/markup.js module -------------------
 * Extension (not replacement): the committed (a)-(d) tests above are
 * untouched. These tests pin the NEW module's Uint8Array-body entry point,
 * its palette/index exports, and its fail-closed RangeError edges.
 */

test('rop4 markup module: exports mirror the reference constants byte-exact', async () => {
  const mod = await import('../src/render/rop4/markup.js');
  assert.deepEqual({ ...mod.ROP4_MARKUP_COLOR_INDEX }, { ...ROP4_MARKUP_COLOR_INDEX });
  assert.deepEqual([...mod.ROP4_MARKUP_PALETTE], [...ROP4_MARKUP_PALETTE]);
  assert.deepEqual({ ...mod.ROP4_MARKUP_ADVANCE }, { ...ROP4_MARKUP_ADVANCE });
  assert.deepEqual([...mod.ROP4_MARKUP_CONTROL_SET].sort(), [...ROP4_MARKUP_CONTROL_SET].sort());
  assert.equal(typeof mod.parseRoP4Markup, 'function');
});

test('rop4 markup module: Korean line df173 e6 parses to the reference segments', async () => {
  const mod = await import('../src/render/rop4/markup.js');
  const corpus = loadCorpus();
  const byKey = new Map(corpus.map((e) => [`${e.assetId}:${e.id}`, e]));
  const e = byKey.get('173:6');
  const body = Buffer.from(e.hex, 'hex').subarray(0, -1);
  const got = mod.parseRoP4Markup(body, 'df173 e6');
  assert.deepEqual(got, parseRoP4Markup(e.hex, 'df173 e6'));
  assert.deepEqual(got, [
    { t: 'text', s: '형이 얼어 죽을까봐 군불까지 넣어줬나?' },
    { t: 'look', n: 14, raw: '#14' },
    { t: 'pause' },
    { t: 'nl' },
    { t: 'look', n: 18, raw: '#18' },
    { t: 'text', s: '고마워 죽겠네!' },
    { t: 'look', n: 14, raw: '#14' },
  ]);
});

test('rop4 markup module: multi-page tutorial df172 e2 carries 2 pauses, colors, newlines', async () => {
  const mod = await import('../src/render/rop4/markup.js');
  const corpus = loadCorpus();
  const byKey = new Map(corpus.map((e) => [`${e.assetId}:${e.id}`, e]));
  const e = byKey.get('172:2');
  const body = Buffer.from(e.hex, 'hex').subarray(0, -1);
  const got = mod.parseRoP4Markup(body, 'df172 e2');
  assert.deepEqual(got, parseRoP4Markup(e.hex, 'df172 e2'));
  assert.equal(got.filter((s) => s.t === 'pause').length, 2, 'two typewriter pauses');
  assert.ok(got.some((s) => s.t === 'color' && s.color === 1), 'color1 header survives');
  assert.ok(got.some((s) => s.t === 'color' && s.color === 4), 'color4 body spans survive');
  assert.ok(got.filter((s) => s.t === 'nl').length >= 5, 'multi-page newlines survive');
  assert.ok(got.some((s) => s.t === 'text' && s.s.includes('[아이템 조합]')), 'literal brackets kept as text');
});

test('rop4 markup module: spot shapes — colors, speed, hint header, brackets literal', async () => {
  const mod = await import('../src/render/rop4/markup.js');
  const enc = new TextEncoder();
  const ascii = (s) => Uint8Array.from(enc.encode(s));
  assert.deepEqual(mod.parseRoP4Markup(ascii('|[HINT]&')), [
    { t: 'color', color: 1 }, { t: 'text', s: '[HINT]' }, { t: 'color', color: 0 },
  ]);
  assert.deepEqual(mod.parseRoP4Markup(ascii('}')), [{ t: 'color', color: 4 }]);
  assert.deepEqual(mod.parseRoP4Markup(ascii('a>2b>0.')), [
    { t: 'text', s: 'a' }, { t: 'speed', n: 2 }, { t: 'text', s: 'b' },
    { t: 'speed', n: 0 }, { t: 'text', s: '.' },
  ]);
  // Palette index mapping per char.
  for (const [ch, idx] of [['&', 0], ['|', 1], ['$', 2], ['{', 3], ['}', 4]]) {
    assert.deepEqual(mod.parseRoP4Markup(ascii(ch)), [{ t: 'color', color: idx }]);
    assert.equal(mod.ROP4_MARKUP_PALETTE[idx], ROP4_MARKUP_PALETTE[idx]);
  }
});

test('rop4 markup module: outline _ per code, untestable from data (zero corpus sites)', async () => {
  const mod = await import('../src/render/rop4/markup.js');
  const enc = new TextEncoder();
  const ascii = (s) => Uint8Array.from(enc.encode(s));
  // Code shape: next unit minus 0x30 -> SetOutColorType, cursor +2.
  assert.deepEqual(mod.parseRoP4Markup(ascii('a_1b')), [
    { t: 'text', s: 'a' }, { t: 'outline', n: 1 }, { t: 'text', s: 'b' },
  ]);
  // Zero corpus sites: assert the census says so, so this stays synthetic-only.
  const fix = JSON.parse(fs.readFileSync(CENSUS_FIX, 'utf8'));
  assert.equal(fix.bytes['0x5f'].occ, 0, '_ has zero corpus occurrences');
  assert.equal(fix.bytes['0x5f'].chunks, 0, '_ has zero corpus chunks');
  // Malformed outline fails closed.
  assert.throws(() => mod.parseRoP4Markup(ascii('a_x')), RangeError, 'bad outline arg');
  assert.throws(() => mod.parseRoP4Markup(ascii('a_')), RangeError, 'truncated outline');
});

test('rop4 markup module: the three # edges fail closed with RangeError', async () => {
  const mod = await import('../src/render/rop4/markup.js');
  const corpus = loadCorpus();
  const byKey = new Map(corpus.map((e) => [`${e.assetId}:${e.id}`, e]));
  const bodyOf = (key) => Buffer.from(byKey.get(key).hex, 'hex').subarray(0, -1);
  assert.throws(() => mod.parseRoP4Markup(bodyOf('197:18'), 'df197 e18'), RangeError, 'trailing #');
  assert.throws(() => mod.parseRoP4Markup(bodyOf('197:21'), 'df197 e21'), RangeError, '#*');
  assert.throws(() => mod.parseRoP4Markup(bodyOf('215:13'), 'df215 e13'), RangeError, '#0..');
});

test('rop4 markup module: full-corpus gate 16,698/16,701 with reference parity', async () => {
  const mod = await import('../src/render/rop4/markup.js');
  const corpus = loadCorpus();
  const skip = new Set(['197:18', '197:21', '215:13']);
  let parsed = 0;
  for (const e of corpus) {
    const key = `${e.assetId}:${e.id}`;
    if (skip.has(key)) continue;
    const body = Buffer.from(e.hex, 'hex').subarray(0, -1);
    assert.deepEqual(
      mod.parseRoP4Markup(body, `df${e.assetId} e${e.id}`),
      parseRoP4Markup(e.hex, `df${e.assetId} e${e.id}`),
      `parity df${e.assetId} e${e.id}`,
    );
    parsed += 1;
  }
  assert.equal(parsed, 16698, '16,698/16,701 parse clean; the 3 edges are the only exclusions');
});
