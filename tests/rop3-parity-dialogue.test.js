/** Pack-3 (RoP3) dialogue textbox native parity — the EventMgr textbox machine,
 * the HF_* walkers and the glyph pixels, replayed against vectors produced by
 * running the guest's OWN routines under unicorn:
 *   tools/rop-audit/rop3-dialogue-cpu.py -> tests/fixtures/rop3-parity-dialogue/native-vectors.json
 *   guest: .analysis/rop3/native/guest3.arm32
 *
 * Findings fixed (each cited to its instructions):
 *   P1 ASCII is PROPORTIONAL: every span counter and drawer reads
 *      HF_getRealEngWidth @0x62d40 (_iWidthEng @0xa808c for 0x20..0x7d,
 *      WIDTH_ENG 7 otherwise) and advances width+1 (' ' 4, '.' 3). The port
 *      advanced every ASCII byte 7 (wrap, centring and spacing all off).
 *   P2 "'N" (HF_IsSpeedChar @0x62db4) and "#N" (HF_IsLookChar @0x62da4) are
 *      two-byte in-text controls, never drawn: the drawer calls
 *      EventMgr_setTextSpeed(N) @0x669b4 / setTalkerMotion(N) @0x669cc. 465
 *      corpus strings carry them; the port drew "#0" / "'2" as glyphs.
 *   P3 typing speed (+0x8a, EventMgr_setCurLineLength @0x4823c): 0 one glyph
 *      per frame, 1 a word per frame (HF_GetNextWordForPanicR @0x632b4), 2 one
 *      glyph every TALK_SPEED[2]+1 = 5 frames (TALK_SPEED @0xa805c).
 *   P4 the pause char stops the DRAW at the (skip+1)-th '`' (@0x66654) and
 *      freezes typing until an OK releases it (keyPressedInTextBox @0x48c30 ->
 *      PauseText(0)); the box shows drawContinue (@0x47618) meanwhile.
 *   P5 the page is the HF_GetByteLenPrintableForPanicR @0x6350c span; the next-
 *      page arrow (drawDnArrow @0x478b4) lands on EVERY fully typed page — the
 *      last one included; the port only drew it while more pages remained.
 *   P6 base text colour HF_SetColor(0xc7c1b8) @0x47530 (the port drew #ffffff).
 *   P7 the glyph cells: ASCII drops one row (the 8-wide arm), and the Hangul
 *      vowel-row table G4 is the int32 table each drawer indexes at
 *      0xa00c0/0xa0110/0xa0160 — the port's 0xa0154 read mis-composed 61
 *      syllables (룸 붙 흙 ...); see tests/rop3-font-atlas.test.js.
 *   P8 mode-2 box Y = CY - (((n-1)*5 + n*HEIGHT_HAN) >> 1) with n from
 *      EventMgr_getSelectBarLine @0x41c34 (HF_GetLineCount at lcdW-0x1d)
 *      (@0x48958-0x489b4); mode-8 box Y = showY+showH - 16*lines - 0x13
 *      (@0x48a1c-0x48a54). The port dropped the n*11 term / used 5 per line.
 *   P9 the touch-phone SKIP art (GUI child 0x1b at (0, lcdH-h), anchor 9,
 *      @0x476b8-0x4770c) is part of every flag box.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  ROP3_ENG_WIDTHS, ROP3_TALK_SPEED, rop3Cells, rop3TextBoxPages, rop3DrawWalk, rop3DrawGlyph,
  rop3OpenTextBox, rop3TextBoxTick, rop3TextBoxKey, rop3TextBoxDrawPlan, rop3TextOpBox, rop3TextBoxWidth,
  rop3EngWidth, rop3NextLen, rop3NextWord,
} from '../src/render/rop3/textbox.js';
import { rope3CharAdvance, rope3CharExtent, layoutRoP3Text } from '../src/render/rop3/text.js';
import { createBitmapFont } from '../src/render/font.js';
import { createRoP3Boot } from '../src/game/rop3/boot.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-dialogue', 'native-vectors.json'), 'utf8'));
const GLYPHS = path.join(ROOT, 'public', 'assets3', 'font-glyphs.json');
const font = fs.existsSync(GLYPHS) ? createBitmapFont(JSON.parse(fs.readFileSync(GLYPHS, 'utf8'))) : null;
const word = (a) => BIN.readUInt32LE(a);
const dataByte = (va) => BIN[va - 0x1000]; // RW segment: file offset = VA - 0x1000

function pixHash(glyphs) {
  const set = new Set();
  const ctx = { fillStyle: '', fillRect(x, y) { set.add(`${x},${y},${this.fillStyle.slice(1)}`); } };
  for (const g of glyphs) rop3DrawGlyph(ctx, font, g.char, g.x, g.y, g.color);
  const px = [...set].map((s) => s.split(',')).map(([x, y, c]) => [+x, +y, c])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : 1));
  return crypto.createHash('sha1').update(px.map((p) => `${p[0]},${p[1]},${p[2]}`).join(';')).digest('hex');
}

/** Port replay of one machine run under the generator's key policy. */
function runPort(text, op, operands, policy, frames = 400) {
  const o = rop3TextOpBox(op, operands, { lcdH: 400 });
  const tb = rop3OpenTextBox({ raw: text, op, mode: o.mode, width: rop3TextBoxWidth({ mode: o.mode, op }, 240), maxLines: o.maxLines, hold: o.hold });
  const trace = [];
  let pf = 0;
  let last = -1;
  for (let f = 0; f < frames; f += 1) {
    if (rop3TextBoxTick(tb).close) { trace.push(['closed', f]); break; }
    const plan = rop3TextBoxDrawPlan(tb, { lcdW: 240, lcdH: 400, show: { x: 0, y: 0, w: 240, h: 400 } });
    pf = tb.pageStart === last ? pf + 1 : 1;
    last = tb.pageStart;
    const chrome = [];
    if (plan.sheet) chrome.push(['blend', 0, plan.boxY, 240, 400 - plan.boxY, 3, 0x4b4a4a]);
    if (plan.skip) chrome.push(['gbm', plan.skip.child, plan.skip.x, 400 - 18, plan.skip.anchor]); // child 0x1b is 42x18
    if (plan.marker) chrome.push([plan.marker.kind, plan.marker.x, plan.marker.y]);
    const row = [f, tb.cursor, tb.pageStart, tb.pageLen, tb.pauseState, (tb.speed << 24) >> 24, tb.motion ?? 0, tb.dwell, pixHash(plan.glyphs).slice(0, 12), chrome];
    const typed = tb.cursor >= tb.pageLen;
    const press = policy === 'wait' ? (tb.pauseState === 1 || typed) : (pf === 2 || tb.pauseState === 1 || typed);
    if (press) {
      row.push('key');
      if (rop3TextBoxKey(tb) === 'close') { trace.push(row); trace.push(['closed', f + 1]); break; }
    }
    trace.push(row);
  }
  return trace;
}

test('guest words behind the fixes (P1..P9)', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(crypto.createHash('sha256').update(BIN).digest('hex'), V.source.sha256, 'vectors come from this very guest');
  const pins = [
    [0x62d48, 0xe352005d, 'HF_getRealEngWidth: cmp r2,#0x5d (table 0x20..0x7d)'],
    [0x62da4, 0xe3500023, "HF_IsLookChar: cmp r0,#0x23 '#'"],
    [0x62db4, 0xe3500027, "HF_IsSpeedChar: cmp r0,#0x27 '"],
    [0x62d94, 0xe3500060, 'HF_IsPauseChar: cmp r0,#0x60'],
    [0x669b4, 0xebff6b97, 'drawer -> EventMgr_setTextSpeed'],
    [0x669cc, 0xebff6b86, 'drawer -> EventMgr_setTalkerMotion'],
    [0x4830c, 0xeb006c4a, 'setCurLineLength speed 0 -> HF_GetNextLenForPanicR (one glyph)'],
    [0x48330, 0xeb006bdf, 'setCurLineLength speed 1 -> HF_GetNextWordForPanicR'],
    [0x47530, 0xe59f046c, 'drawTextFrame: ldr r0,=0xc7c1b8 (base colour)'],
    [0x479a4, 0x00c7c1b8, 'the base colour literal'],
    [0x478b4, 0xebffea52, 'flag box fully typed -> drawDnArrow (no more-pages gate)'],
    [0x47618, 0xebffea9d, 'paused & typing -> drawContinue'],
    [0x489a4, 0xe16202a1, 'mode 2: smultb r2,r1,r2 (n * HEIGHT_HAN)'],
    [0x41c50, 0xe246201d, 'getSelectBarLine: lcdW - 0x1d'],
    [0x476d4, 0xe3a0101b, 'touch SKIP art: GUI child 0x1b'],
  ];
  for (const [a, w, why] of pins) assert.equal(word(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
  assert.deepEqual(Array.from({ length: 94 }, (_, k) => dataByte(0xa808c + k)), [...ROP3_ENG_WIDTHS], '_iWidthEng @0xa808c');
  assert.deepEqual(V.iWidthEng.slice(0, 94), [...ROP3_ENG_WIDTHS]);
  assert.deepEqual(Array.from({ length: 3 }, (_, k) => dataByte(0xa805c + k)), [...ROP3_TALK_SPEED].slice(0, 3), 'TALK_SPEED @0xa805c = 1,1,4');
});

test('P1: proportional ASCII metrics reach the shared text layout too', () => {
  assert.equal(rop3EngWidth(' '), 3);
  assert.equal(rope3CharAdvance(' '), 4);
  assert.equal(rope3CharAdvance('.'), 3);
  assert.equal(rope3CharExtent('?'), 6);
  assert.equal(rope3CharAdvance('~'), 8, '0x7e is outside the table: WIDTH_ENG 7 (+1)');
  assert.equal(rope3CharAdvance('가'), 11);
  assert.equal(layoutRoP3Text('가 나.', { width: 220 }).pages[0].lines[0].width, 11 + 4 + 11 + 3);
});

test('P1/P5: every corpus string pages exactly as HF_GetByteLenPrintableForPanicR (wrap 220x3 and 200x5)', () => {
  let n = 0;
  for (const row of V.corpus) {
    assert.deepEqual(rop3TextBoxPages(row.text, 220, 3), row.spans220x3, `220x3 ${JSON.stringify(row.text)}`);
    assert.deepEqual(rop3TextBoxPages(row.text, 200, 5), row.spans200x5, `200x5 ${JSON.stringify(row.text)}`);
    n += 1;
  }
  assert.ok(n > 9000, `${n} strings`);
});

// Two debug strings draw bytes the native drawer turns into GARBAGE glyph cells
// (a non-KS syllable 쫒 = CP949 a6 69, and a speed control that swallows a
// lead byte so the trail is drawn as a lead): the served atlas carries only the
// 2350 KS cells, so those two pages cannot match pixel for pixel.
const GARBAGE_GLYPH_STRINGS = new Set(['이사람들 빨리 쫒아내요!', "깜빡 잠이 들었'S'하'보넨fddg'네'seld요"]);

test('P1/P2/P6/P7: every corpus page draws the SAME pixels as HF_DrawTextAnchorH2ForPanicR (mode-0 pen)', (t) => {
  if (!font) return t.skip('public/assets3/font-glyphs.json not staged');
  let pages = 0;
  const bad = [];
  for (const row of V.corpus) {
    const cells = rop3Cells(row.text);
    let pos = 0;
    row.spans220x3.forEach((ln, k) => {
      const walk = rop3DrawWalk(cells, { start: pos, end: pos + ln, width: 220, x: 10, y: 330, pauseSkip: 0x7f });
      if (pixHash(walk.glyphs) !== row.pix220[k] && !GARBAGE_GLYPH_STRINGS.has(row.text)) bad.push(`${JSON.stringify(row.text)} p${k}`);
      pos += ln;
      pages += 1;
    });
  }
  assert.deepEqual(bad.slice(0, 10), [], `${bad.length}/${pages} pages differ`);
});

test('P2..P5/P8/P9: the textbox machine replays the emulated tickMovie/drawText/keyPressedInTextBox frame traces', (t) => {
  if (!font) return t.skip('public/assets3/font-glyphs.json not staged');
  const bad = [];
  for (const m of V.machine) {
    const text = V.corpus[m.i].text;
    if (GARBAGE_GLYPH_STRINGS.has(text)) continue;
    const tr = runPort(text, m.op, m.operands, m.policy);
    const h = crypto.createHash('sha1').update(JSON.stringify(tr)).digest('hex');
    if (h !== m.sha1) {
      let detail = '';
      if (m.trace) {
        let k = 0;
        while (k < Math.min(tr.length, m.trace.length) && JSON.stringify(tr[k]) === JSON.stringify(m.trace[k])) k += 1;
        detail = ` frame ${k}: port ${JSON.stringify(tr[k])} native ${JSON.stringify(m.trace[k])}`;
      }
      bad.push(`op${m.op}/${m.policy} ${JSON.stringify(text)}${detail}`);
    }
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length}/${V.machine.length} runs differ`);
  assert.ok(V.machine.length > 2000);
});

test('P3: speed 2 types one glyph every 5 frames; speed 1 a word per frame', () => {
  const cells = rop3Cells("가나 다라.");
  assert.equal(rop3NextLen(cells, 0, 0), 2);
  assert.equal(rop3NextWord(cells, 0, 0), 5, 'the word runs to (and includes) the space delimiter');
  const tb = rop3OpenTextBox({ raw: "'2가나다라마", op: 56, width: 220 });
  const seen = [];
  for (let f = 0; f < 12; f += 1) { rop3TextBoxTick(tb); seen.push(tb.cursor); }
  assert.deepEqual(seen, [4, 4, 4, 4, 4, 6, 6, 6, 6, 6, 8, 8], 'the first glyph lands before the draw meets the control; then 1 per 5 frames');
});

test('P4: a pause freezes typing until one OK releases it', () => {
  const tb = rop3OpenTextBox({ raw: '가나`다라', op: 56, width: 220 });
  for (let f = 0; f < 6; f += 1) rop3TextBoxTick(tb);
  assert.equal(tb.pauseState, 1);
  const frozen = tb.cursor;
  rop3TextBoxTick(tb);
  assert.equal(tb.cursor, frozen, 'tickTextBox skips setCurLineLength while _iPauseState == 1 (@0x483b0)');
  assert.equal(rop3TextBoxKey(tb), 'unpause');
  rop3TextBoxTick(tb);
  assert.ok(tb.cursor > frozen);
});

test('P10 drawContinue @0x42094: steady 0x12 at (x,y) + 0x11 at (x+3,y) while MainFrame%10 <= 4', async () => {
  if (BIN) {
    for (const [a, w, why] of [
      [0x420a4, 0xeb010b53, 'bl MainFrame_Get'], [0x420d0, 0xe3530004, 'cmp r3,#4'],
      [0x420d4, 0xda000023, 'ble 0x42168'], [0x420e8, 0xe3a01012, 'mov r1,#0x12 (steady)'],
      [0x4214c, 0xe1a01006, 'mov r1,r6 (x)'], [0x42170, 0xe3a01011, 'mov r1,#0x11 (blink)'],
      [0x421dc, 0xe2861003, 'add r1,r6,#3 (x+3)'], [0x421f0, 0xeaffffba, 'b 0x420e0 (into the 0x12 draw)'],
      [0x4215c, 0xebffee38, 'bl DM_DrawEffect (0x12)'], [0x421ec, 0xebffee14, 'bl DM_DrawEffect (0x11)'],
    ]) assert.equal(word(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
  }
  const log = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {}, rect() {}, roundRect() {}, strokeRect() {}, clearRect() {},
    fillRect() {}, putImageData() {}, createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage(img, x, y) { log.push({ src: img?.__src, x, y }); },
  };
  const renderer = { ctx, async loadImage(src) { return { __src: String(src), width: 16, height: 16, px: new Uint8ClampedArray(16 * 16 * 4) }; } };
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', name), 'utf8'));
  const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/' });
  const maps = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'maps.json'), 'utf8'));
  const raw = maps.scenes[0].strings.entries.find((e) => e.id === 31).text;
  boot.session.wait = 'dialogue';
  boot.session.dialogue = { rawText: raw, mode: 0, opcode: 37, battleFace: false };
  let view = null;
  for (let i = 0; i < 600; i += 1) {
    view = boot.paintDialogue(raw, { mode: 0, frameNo: 0 });
    if (view.marker?.kind === 'continue') break;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  assert.equal(view.marker?.kind, 'continue', 'the paused box shows drawContinue');
  assert.equal(view.revealed, 10);
  assert.deepEqual([view.marker.x, view.marker.y], [221, 375]);
  const rec = boot.pack3.manifest.recordByName.get('i/MGR_GUI');
  const guiSrc = (rec.imageIds || []).map((id) => boot.pack3.manifest.imageById.get(id).src);
  // A LIVE box (S09-13) reads the MainFrame/evtClock counter, which
  // renderRoom steps once per frame; frameNo is only the observation override.
  for (const f of [0, 1, 2, 3, 4]) {
    if (f > 0) await boot.renderRoom({ animate: true });
    log.length = 0;
    const v = boot.paintDialogue(raw, { mode: 0, frameNo: f });
    assert.deepEqual(log.filter((b) => b.y === 375).map((b) => [guiSrc.indexOf(b.src), b.x]), [[17, 224], [18, 221]], `frame ${f}: 0x11 at x+3 then 0x12`);
    assert.deepEqual([v.marker.visible, v.marker.cells], [true, 2], `frame ${f} marker`);
  }
  for (const f of [5, 6, 7, 8, 9]) {
    await boot.renderRoom({ animate: true });
    log.length = 0;
    const v = boot.paintDialogue(raw, { mode: 0, frameNo: f });
    assert.deepEqual(log.filter((b) => b.y === 375).map((b) => [guiSrc.indexOf(b.src), b.x]), [[18, 221]], `frame ${f}: 0x12 alone`);
    assert.deepEqual([v.marker.visible, v.marker.cells], [true, 1], `frame ${f} marker`);
  }
  log.length = 0;
  // Observation paints (not the live wait) still take the explicit frameNo.
  const vn = boot.paintDialogue(`${raw}.`, { mode: 0, opcode: 56, frameNo: null });
  assert.deepEqual(log.filter((b) => b.y === 375), []);
  assert.deepEqual([vn.marker.visible, vn.marker.cells], [false, 0], 'a missing frame counter fails closed');
});
