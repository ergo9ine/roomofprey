/** GAME-PACK 4 (RoP4) dialogue + select-box layout tests (P6: text box + choice bars).
 *
 *  What this proves, all from the RoP4 guest (never ported from RoP1/2/3):
 *  - line rule: `;` breaks the laid-out line (GetByteLenPrintable @0x7c2dc,
 *    DrawSDKString @0x7cd78 -> newline @0x7d048). Empty lines are kept: the
 *    native line counter counts them.
 *  - page rule: backtick splits pages (IsPauseChar @0x7bcec; DrawSDKString
 *    consumes it zero-width @0x7c97c — the sole time-stop in the draw path;
 *    staged tap reveal KeyPressedInTextBox @0x85874 via SetCurLineLength
 *    @0x848c4). Corpus proof: 1,839/16,698 chunks carry >=1 pause
 *    (B 1,355 + C 484); 1,837 lay out to >=2 content pages — the only two
 *    pause-carrying single-page chunks are df202 e4 and df271 e4 (trailing
 *    `` `& `` color tail, no text after the pause); 65 chunks lay out to
 *    >=3 pages. Tap-vs-timed wait mechanics stay UNKNOWN (markup.js).
 *  - metrics: wide glyphs advance 10 (GetRealHanWidth @0x7bd2c), U+0020
 *    advances 3 and other non-ASCII-latin advances 7 (GetRealEngWidth
 *    @0x7bf9c); ASCII U+0021..U+007E advances are UNKNOWN (getSubStringSize
 *    @0x7833c, cell assignment UNKNOWN per mxfont.js) and surface as
 *    widthUnknown, never a guessed number. Line height, box rect, bar
 *    rects/order, native cursor init, FColor/BColor roles are named
 *    UNKNOWNs (DrawSelect @0x85f54 / DrawTextFrame @0x83e40 immediates
 *    unaudited).
 *  - select layout: 104/106 draw three bars, 105/107 two (SetSelMenu
 *    @0xab65c sb/maxsel; DrawSelect @0x85f54 draws sb bars); 106/107 carry
 *    a question box (SetSelect @0x874e4 bls @0x876d8 SetTextBox tail);
 *    cursor rejects >= barCount (SetCurSel @0xab6fc); timer byte unsigned
 *    seconds, 0 = untimed, expiry commits nothing (DrawSTimer @0x85a3c).
 *  - six real chunks spanning both bands (fixture
 *    tests/fixtures/rop4-dialogue/chunks.json, hex pinned against
 *    tests/fixtures/rop4-scenario/scenario.json): Korean line df173 e2,
 *    Korean pause line df173 e6, multi-page tutorial df172 e2 (3 pages),
 *    C-band pause df350 e6, C-band header df348 e0, and an op107 select
 *    group with question box (scene-53 strings 213/214/215).
 *
 *  Owns ONLY this file + tests/fixtures/rop4-dialogue/. Reads scenario +
 *  markup fixtures and src/render/rop4/{markup,dialogue}.js. Never renders
 *  pixels, never opens images: asserts on segment lists, line breaks, page
 *  boundaries, bar positions and counts only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseRoP4Markup } from '../src/render/rop4/markup.js';
import {
  ROP4_DIALOGUE_PALETTE,
  ROP4_DIALOGUE_HAN_ADVANCE,
  ROP4_DIALOGUE_SPACE_ADVANCE,
  ROP4_DIALOGUE_OTHER_ADVANCE,
  ROP4_DIALOGUE_UNKNOWN,
  ROP4_SELECT_BARS,
  ROP4_SELECT_QUESTION_OPS,
  ROP4_DIALOGUE_HOST_NOTES,
  measureRoP4Run,
  layoutRoP4Dialogue,
  layoutRoP4Select,
} from '../src/render/rop4/dialogue.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-dialogue', 'chunks.json');

const CP949 = new TextDecoder('euc-kr', { fatal: true });

function loadCorpus() {
  const d = JSON.parse(fs.readFileSync(SCENARIO, 'utf8'));
  const out = [];
  for (const x of d.scenes) for (const e of x.strings.entries) out.push({ assetId: x.assetId, band: 'B', id: e.id, hex: e.hex });
  for (const x of d.systemBanks) for (const e of x.strings.entries) out.push({ assetId: x.assetId, band: 'C', id: e.id, hex: e.hex });
  return out;
}

function bodyOf(entry) {
  return Uint8Array.from(Buffer.from(entry.hex, 'hex').subarray(0, -1));
}

function textOf(entry) {
  return CP949.decode(Buffer.from(entry.hex, 'hex').subarray(0, -1));
}

function loadFixture() {
  const fix = JSON.parse(fs.readFileSync(FIX, 'utf8'));
  assert.equal(fix.encoding, 'cp949-hex-nul-terminated');
  return fix;
}

/* ---------------- (a) grounded metrics + named UNKNOWNs ---------------- */

test('rop4 dialogue metrics: grounded advances, palette, UNKNOWNs named', () => {
  assert.equal(ROP4_DIALOGUE_HAN_ADVANCE, 10); // GetRealHanWidth @0x7bd2c constant
  assert.equal(ROP4_DIALOGUE_SPACE_ADVANCE, 3); // GetRealEngWidth @0x7bf9c U+0020
  assert.equal(ROP4_DIALOGUE_OTHER_ADVANCE, 7); // GetRealEngWidth @0x7bf9c outside 0x21..0x7E
  assert.deepEqual([...ROP4_DIALOGUE_PALETTE], ['#FFFFFF', '#AB5636', '#A32D24', '#D78330', '#C69F59']);
  for (const k of ['lineHeight', 'boxRect', 'barRects', 'barOrder', 'asciiAdvance', 'cursorInit', 'pauseWait', 'colorSlots', 'cursorSprite']) {
    assert.ok(typeof ROP4_DIALOGUE_UNKNOWN[k] === 'string' && ROP4_DIALOGUE_UNKNOWN[k].startsWith('UNKNOWN'), `UNKNOWN.${k} named`);
  }
  assert.deepEqual(ROP4_SELECT_BARS, { 104: 3, 105: 2, 106: 3, 107: 2 });
  assert.deepEqual([...ROP4_SELECT_QUESTION_OPS], [106, 107]);
});

test('rop4 dialogue measure: han x10, space x3, ascii UNKNOWN never guessed', () => {
  const han = measureRoP4Run('삭막함', 3);
  assert.equal(han.han, 3);
  assert.equal(han.widthPx, 30);
  assert.equal(han.widthUnknown, false);
  const sp = measureRoP4Run('a b', null);
  assert.equal(sp.space, 1);
  assert.equal(sp.asciiUnknown, 2); // 'a','b' counted, not measured
  assert.equal(sp.widthPx, 3); // only the grounded space advance
  assert.equal(sp.widthUnknown, true);
  const punct = measureRoP4Run('..', null);
  assert.equal(punct.widthPx, 0); // zero grounded width: nothing invented
  assert.equal(punct.widthUnknown, true);
  assert.throws(() => measureRoP4Run('x', 9), RangeError, 'bad color fails closed');
});

/* ---------------- (b) fixture: six real chunks, hex pinned ---------------- */

test('rop4 dialogue fixture: six chunks spanning both bands, hex == scenario', () => {
  const fix = loadFixture();
  const corpus = loadCorpus();
  const byKey = new Map(corpus.map((e) => [`${e.assetId}:${e.id}`, e]));
  assert.equal(corpus.length, 16701);
  const bankEntries = fix.entries.filter((e) => e.hex);
  const nested = fix.entries.flatMap((e) => (e.hex ? [e] : [e.question, ...(e.options ?? [])]));
  assert.equal(bankEntries.length, 5); // 5 dialogue chunks
  assert.equal(nested.length, 8); // + 3 select strings (question + 2 options)
  for (const e of nested) {
    const c = byKey.get(`${e.assetId}:${e.entryId}`);
    assert.ok(c, `df${e.assetId} e${e.entryId} exists in the corpus`);
    assert.equal(e.hex, c.hex, `df${e.assetId} e${e.entryId} wire hex == scenario`);
    assert.equal(textOf(e), textOf(c));
  }
  const bands = new Set(fix.entries.flatMap((e) => (e.band ? [e.band] : ['B'])));
  assert.ok(bands.has('B') && bands.has('C'), 'both bands spanned');
  const sel = fix.entries.find((e) => e.key === 'select-question-107');
  assert.deepEqual(sel.operands, [0, 0, 213, 214, 215, 9]);
  assert.equal(sel.opcode, 107);
});

test('rop4 dialogue layout: Korean line df173 e2 is one page, colors kept, widths grounded', () => {
  const fix = loadFixture();
  const e = fix.entries.find((x) => x.key === 'korean-line');
  const segs = parseRoP4Markup(bodyOf(e), 'df173 e2');
  // `}눈을 뜨면, 보나마나 {삭막함 넘치는 장소&}겠지.&` (markup spots.json #1):
  // the `&}` pair emits two color events with no text between (no run for 0).
  assert.deepEqual(segs, [
    { t: 'color', color: 4 },
    { t: 'text', s: '눈을 뜨면, 보나마나 ' },
    { t: 'color', color: 3 },
    { t: 'text', s: '삭막함 넘치는 장소' },
    { t: 'color', color: 0 },
    { t: 'color', color: 4 },
    { t: 'text', s: '겠지.' },
    { t: 'color', color: 0 },
  ]);
  const laid = layoutRoP4Dialogue(segs, 'df173 e2');
  assert.equal(laid.stats.pageCount, 1);
  assert.equal(laid.stats.lineCount, 1);
  assert.equal(laid.pages.length, 1);
  assert.equal(laid.pages[0].empty, false);
  const line = laid.lines[0];
  assert.ok(line.text.includes('삭막함 넘치는 장소'), 'Korean text survives layout');
  assert.deepEqual(line.runs.map((r) => r.color), [4, 3, 4]);
  // Width: han x10 + spaces x3 only; ',' and '.' are ASCII -> UNKNOWN.
  const hanCount = [...line.text].filter((ch) => ch.codePointAt(0) > 0xff).length;
  const spaceCount = [...line.text].filter((ch) => ch === ' ').length;
  assert.equal(line.widthPx, hanCount * 10 + spaceCount * 3);
  assert.equal(line.widthUnknown, true); // ',' and '.' present
});

test('rop4 dialogue layout: Korean pause line df173 e6 is two pages, looks zero-width', () => {
  const fix = loadFixture();
  const e = fix.entries.find((x) => x.key === 'korean-pause-newline');
  const segs = parseRoP4Markup(bodyOf(e), 'df173 e6');
  assert.deepEqual(segs, [
    { t: 'text', s: '형이 얼어 죽을까봐 군불까지 넣어줬나?' },
    { t: 'look', n: 14, raw: '#14' },
    { t: 'pause' },
    { t: 'nl' },
    { t: 'look', n: 18, raw: '#18' },
    { t: 'text', s: '고마워 죽겠네!' },
    { t: 'look', n: 14, raw: '#14' },
  ]);
  const laid = layoutRoP4Dialogue(segs, 'df173 e6');
  assert.equal(laid.stats.pauseCount, 1);
  assert.equal(laid.stats.pageCount, 2);
  assert.equal(laid.stats.nonEmptyPages, 2);
  assert.equal(laid.pages[0].lines[0].text, '형이 얼어 죽을까봐 군불까지 넣어줬나?');
  assert.equal(laid.pages[1].lines[1].text, '고마워 죽겠네!');
  // Look events ride the line zero-width: they add events, not text/pages.
  assert.deepEqual(laid.pages[0].lines[0].events, [{ t: 'look', n: 14, raw: '#14' }]);
  assert.equal(laid.pages[1].lines[1].events.length, 2);
});

test('rop4 dialogue layout: multi-page tutorial df172 e2 is three pages', () => {
  const fix = loadFixture();
  const e = fix.entries.find((x) => x.key === 'multipage-tutorial');
  const segs = parseRoP4Markup(bodyOf(e), 'df172 e2');
  assert.equal(segs.filter((s) => s.t === 'pause').length, 2);
  const laid = layoutRoP4Dialogue(segs, 'df172 e2');
  assert.equal(laid.stats.pauseCount, 2);
  assert.equal(laid.stats.pageCount, 3);
  assert.equal(laid.stats.nonEmptyPages, 3);
  // Leading `;` lays out a faithful empty first line (native line counter @0x7c2dc counts it).
  assert.equal(laid.pages[0].lines[0].text, '');
  assert.ok(laid.pages[0].lines.some((l) => l.text.includes('[아이템 조합]')), 'literal brackets kept');
  assert.ok(laid.pages[0].lines.some((l) => l.runs.some((r) => r.color === 1)), 'color1 header survives');
});

test('rop4 dialogue layout: C-band chunks df350 e6 (pause) and df348 e0 (header)', () => {
  const fix = loadFixture();
  const pause = fix.entries.find((x) => x.key === 'c-pause');
  const laidP = layoutRoP4Dialogue(parseRoP4Markup(bodyOf(pause), 'df350 e6'), 'df350 e6');
  assert.equal(laidP.stats.pauseCount, 1);
  assert.equal(laidP.stats.pageCount, 2);
  const head = fix.entries.find((x) => x.key === 'c-hint');
  assert.equal(textOf(head), '|Team;PanicRoom&');
  const laidH = layoutRoP4Dialogue(parseRoP4Markup(bodyOf(head), 'df348 e0'), 'df348 e0');
  assert.equal(laidH.stats.pageCount, 1);
  assert.equal(laidH.stats.lineCount, 2); // `;` line break @0x7c2dc
  assert.deepEqual(laidH.lines.map((l) => l.text), ['Team', 'PanicRoom']);
  assert.ok(laidH.lines.every((l) => l.runs.every((r) => r.color === 1)), 'color1 spans both lines');
  assert.equal(laidH.lines[0].widthUnknown, true); // ASCII 'Team' unmeasured
});

/* ---------------- (c) select-box layout ---------------- */

test('rop4 select layout: op107 group with question box (scene-53 strings 213/214/215)', () => {
  const fix = loadFixture();
  const sel = fix.entries.find((x) => x.key === 'select-question-107');
  const question = textOf(sel.question);
  const options = sel.options.map(textOf);
  assert.ok(question.length > 0 && options.every((o) => o.length > 0), 'real bank strings');
  const laid = layoutRoP4Select({
    opcode: sel.opcode, options, question, timerSec: sel.operands[0], cursor: 0,
  }, 'scene-53 F12');
  assert.equal(laid.barCount, 2); // 105/107 two bars (SetSelMenu @0xab65c)
  assert.equal(laid.bars.length, 2);
  assert.deepEqual(laid.bars.map((b) => b.index), [0, 1]);
  assert.ok(laid.question && laid.question.text === question, 'question box present for 107');
  assert.equal(laid.timer.sec, 0);
  assert.equal(laid.timer.timed, false); // 0 = untimed
  assert.equal(laid.timer.expiry, 'none'); // untimed: DrawSelect @0x85f90-@0x85f98 never calls DrawSTimer
  assert.equal(laid.cursor.position, 0);
  assert.equal(laid.cursor.maxsel, 2);
  // Cursor bound: SetCurSel @0xab6fc rejects asked >= maxsel.
  assert.throws(() => layoutRoP4Select({ opcode: 107, options, question, timerSec: 0, cursor: 2 }, 'oob'), RangeError);
});

test('rop4 select layout: bar counts and question presence per opcode', () => {
  const q = (op) => (ROP4_SELECT_QUESTION_OPS.includes(op) ? 'Q' : null);
  assert.equal(layoutRoP4Select({ opcode: 104, options: ['a', 'b', 'c'], question: q(104), timerSec: 10 }).barCount, 3);
  assert.equal(layoutRoP4Select({ opcode: 105, options: ['a', 'b'], question: q(105), timerSec: 20 }).barCount, 2);
  assert.equal(layoutRoP4Select({ opcode: 106, options: ['a', 'b', 'c'], question: q(106), timerSec: 0 }).question.text, 'Q');
  assert.equal(layoutRoP4Select({ opcode: 104, options: ['a', 'b', 'c'], question: null, timerSec: 0 }).question, null);
  // Fail-closed: wrong bar count, stray/missing question, bad opcode/timer.
  assert.throws(() => layoutRoP4Select({ opcode: 104, options: ['a', 'b'], question: null, timerSec: 0 }), RangeError);
  assert.throws(() => layoutRoP4Select({ opcode: 106, options: ['a', 'b', 'c'], question: null, timerSec: 0 }), RangeError);
  assert.throws(() => layoutRoP4Select({ opcode: 104, options: ['a', 'b', 'c'], question: 'x', timerSec: 0 }), RangeError);
  assert.throws(() => layoutRoP4Select({ opcode: 103, options: ['a'], question: null, timerSec: 0 }), RangeError);
  assert.throws(() => layoutRoP4Select({ opcode: 105, options: ['a', 'b'], question: null, timerSec: -1 }), RangeError);
  assert.throws(() => layoutRoP4Dialogue([{ t: 'bogus' }], 'bad'), RangeError);
});

/* ---------------- (d) page-break rule proven on the corpus ---------------- */

test('rop4 dialogue paging: 1,839 pause-carrying chunks, 1,837 multi-page, 65 with 3+ pages', () => {
  const corpus = loadCorpus();
  assert.equal(corpus.length, 16701);
  const skip = new Set(['197:18', '197:21', '215:13']); // fail-closed markup edges
  // Independent walk (census method: skip CP949 wide units, count narrow 0x60).
  let pauseCarrying = 0;
  let pauseB = 0;
  let pauseC = 0;
  for (const e of corpus) {
    const key = `${e.assetId}:${e.id}`;
    if (skip.has(key)) continue;
    const body = Buffer.from(e.hex, 'hex').subarray(0, -1);
    let hasPause = false;
    for (let i = 0; i < body.length;) {
      const b = body[i];
      if (b >= 0x81 && b <= 0xfe && i + 1 < body.length) {
        const t = body[i + 1];
        if ((t >= 0x41 && t <= 0x5a) || (t >= 0x61 && t <= 0x7a) || (t >= 0x81 && t <= 0xfe)) { i += 2; continue; }
      }
      if (b === 0x60) hasPause = true;
      i += 1;
    }
    if (hasPause) {
      pauseCarrying += 1;
      if (e.band === 'B') pauseB += 1;
      else pauseC += 1;
    }
  }
  assert.equal(pauseCarrying, 1839);
  assert.equal(pauseB, 1355);
  assert.equal(pauseC, 484);
  // Module layout over the same corpus: every pause-carrying chunk reports
  // its pauses, and content pages agree with the walk.
  let multi = 0;
  let threePlus = 0;
  const singlePageWithPause = [];
  for (const e of corpus) {
    const key = `${e.assetId}:${e.id}`;
    if (skip.has(key)) continue;
    const laid = layoutRoP4Dialogue(parseRoP4Markup(bodyOf(e), key), key);
    if (laid.stats.pauseCount >= 1) {
      assert.ok(laid.stats.pageCount >= 1, `${key} pause closes a page`);
      if (laid.stats.nonEmptyPages >= 2) multi += 1;
      else singlePageWithPause.push(key);
      if (laid.stats.pageCount >= 3) threePlus += 1;
    } else {
      assert.equal(laid.stats.pageCount, 1, `${key} pauseless chunk is one page`);
    }
  }
  assert.equal(multi, 1837);
  assert.deepEqual(singlePageWithPause.sort(), ['202:4', '271:4']); // trailing `` `& `` tails
  assert.equal(threePlus, 65);
});

/* ---------------- (e) host notes ---------------- */

test('rop4 dialogue host notes: raster call, colours, cursor, hit areas, select countdown', () => {
  // Was 5; the sixth documents the select countdown, which the choice box draws (DrawSTimer @0x85a3c, select4.js over
  // select-timer.js). A move back to 5 means the countdown host-note was dropped.
  assert.equal(ROP4_DIALOGUE_HOST_NOTES.length, 6);
  const all = ROP4_DIALOGUE_HOST_NOTES.join('\n');
  for (const addr of ['0x7c6d8', '0x375d0', '0xe6ae8', '0xab6fc', '0x85a3c', '0x85874', '0x85f10']) {
    assert.ok(all.includes(addr), `host notes cite ${addr}`);
  }
  assert.ok(all.includes('answers the highlighted bar') && !all.includes('commits nothing'), 'the expiry answer of a highlighted bar is documented');
});
