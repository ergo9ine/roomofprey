/** Pack-4 (RoP4) text parity: the MX bitmap font, EFont layout / draw placement and the EventMgr dialogue
 *  text machine, replayed against vectors produced by running the guest's OWN routines under unicorn:
 *    tools/rop-audit/rop4-text-cpu.py {layout,draw,pixels,machine} -> tests/fixtures/rop4-parity-text/*.json
 *    tools/rop-audit/rop4-font-cpu.py                              -> public/assets4/font-mx.json
 *  guest: .analysis/rop4/native/libroomofprey4.arm32
 *
 *  Findings fixed (each cited to its instructions):
 *   T1 THE FONT WAS NEVER THE FONT. EFont::LoadFont @0x7dbc4 loads UM assets 0x693/0x694 (+0x695 via
 *      MXFont::load @0x612ec) = VFS records df1683_0 / df1684_0 / df1685_0 ('gft2' MX faces, 1746 / 9866 /
 *      4700 B). The staged font-glyphs.json was built from manifest INDEX 1683/1684 (df533_0 / df534_0:
 *      100x100 8bpp pictures of a radio), and every caption fell back to the host rasteriser.
 *      public/assets4/font-mx.json is now baked from the real MX engine (MX_fntDrawString @0x449dc ->
 *      FntGroup_RowModule @0x3f54c), pixel-identical to the real SDKGraphics::drawMXFont path.
 *   T2 ASCII is PROPORTIONAL: GetRealEngWidth @0x7bf9c -> MX_fntGetStringWidth with property 3 = 1
 *      (EFont::LoadFont setMXFontProperty(3,1) @0x7dc54, MX_fntSetProperty case 3 @0x37dfc). The port treated
 *      every ASCII advance as UNKNOWN / 7.
 *   T3 page/line breaking is EFont::GetByteLenPrintable @0x7c22c (+ GetLineCount, GetNextLenEvent,
 *      GetNextWordEvent): the port wrapped host lines.
 *   T4 placement is EFont::DrawSDKString @0x7c6d8: per-glyph pen (+1 gap after the first glyph), 16-px line
 *      pitch (MX height 11 + 5), the wide fit test `width >= 10 + r6` vs ascii `engW + 1 + r6`, centred /
 *      right alignment by GetWidth @0x7c4d0, colour codes (& | $ { } = 0xffffff 0xab5636 0xa32d24 0xd78330
 *      0xc69f59; '&' also resets the MX mode), outline/bold property 0 (3 / 1), pause stop at the matching
 *      '`', speed / look events, the prefix pass for later pages.
 *   T5 the EventMgr text machine (InitTextBox / SetTextBox / SetCurLineLength / TickTextBox /
 *      KeyPressedInTextBox / PauseText): typewriter 1 glyph per frame (speed 0), 1 word (speed 1),
 *      TALK_SPEED[n] + 1 frames per glyph; the first tap completes the page, the next turns it; the wrap
 *      width comes from Scene::InitVar's view struct (viewW - 0x2c / -0x28 / -0x32 / viewW / 100 per mode).
 *   T6 y / x arms per mode (DrawText @0x842a0, DrawTextFrame @0x83e40).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  EFONT_ENG_WIDTHS, EFONT_COLOR_CHARS, EFONT_COLOR_TYPES, EFONT_OUT_COLOR_TYPES,
  getByteLenPrintable, getLineCount, getNextLenEvent, getNextWordEvent, getWidth, drawSDKString,
} from '../src/render/rop4/efont.js';
import { createMxFont, paintOps565 } from '../src/render/rop4/mxtext.js';
import * as TB from '../src/game/rop4/textbox4.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-text');
const readJson = (f) => JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8'));
const word = (a) => BIN.readUInt32LE(a);
const sha1 = (s) => crypto.createHash('sha1').update(s).digest('hex');
const bytesOf = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));

test('guest words behind the fixes (T1..T6)', (t) => {
  if (!BIN) return t.skip('libroomofprey4.arm32 not present');
  const pins = [
    [0x7bcac, 0xe351003b, 'IsEscape: cmp r1,#0x3b (;)'],
    [0x7bcec, 0xe3510060, 'IsPauseChar: cmp r1,#0x60'],
    [0x7bcfc, 0xe3510023, 'IsLookChar: cmp r1,#0x23 (#)'],
    [0x7bd0c, 0xe351003e, 'IsSpeedChar: cmp r1,#0x3e (>)'],
    [0x7bd1c, 0xe351005f, 'IsOutLineChar: cmp r1,#0x5f (_)'],
    [0x7bd2c, 0xe3a0000a, 'GetRealHanWidth: mov r0,#10'],
    [0x7bfb8, 0xe3530020, 'GetRealEngWidth: cmp r3,#0x20'],
    [0x7bfbc, 0x03a00003, 'GetRealEngWidth: space -> 3'],
    [0x7bfc8, 0xe353005d, 'GetRealEngWidth: 0x21..0x7e range (cmp #0x5d)'],
    [0x7bfcc, 0x83a00007, 'GetRealEngWidth: outside -> 7'],
    [0x7c2dc, 0xe35b003b, 'GetByteLenPrintable: ; = new line'],
    [0x7ce20, 0xebffe9ee, 'DrawSDKString: bl SDKUtils::getMXFontHeight'],
    [0x7ce2c, 0xe2813005, 'DrawSDKString: line pitch add r3,r1,#5 (+11 = 16)'],
    [0x7ce04, 0xe083300b, 'DrawSDKString ascii: r3 += fp (the +1)'],
    [0x7d044, 0xeaffff6f, 'DrawSDKString wide: b 0x7ce08 (skips the +fp add)'],
    [0x7cdd0, 0xc2866001, 'DrawSDKString: addgt r6,r6,#1 (gap after the first glyph)'],
    [0x7c75c, 0xe3a01001, 'DrawSDKString: bold = property 0 value 1'],
    [0x7cc5c, 0xe3a01003, 'DrawSDKString: outline = property 0 value 3'],
    [0x7dbf8, 0xe2880003, 'EFont::LoadFont: UM_LoadRes(0x690+3) = df1683_0'],
    [0x7dc04, 0xe2880004, 'EFont::LoadFont: UM_LoadRes(0x690+4) = df1684_0'],
    [0x612f0, 0xe2811005, 'MXFont::load: MX_fntInit table = UM_LoadRes(0x690+5) = df1685_0'],
  ];
  for (const [a, w, why] of pins) assert.equal(word(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
  // data: colour words @0xe6ae8 (+0x14 type colours, +0x30/+0x4c out colours), TALK_SPEED @0xf2f40
  const colourOrder = [0x26, 0x7c, 0x24, 0x7b, 0x7d];
  colourOrder.forEach((c, i) => assert.equal(word(0xe6ae8 + 4 * i), EFONT_COLOR_CHARS[c], `colour char ${c}`));
  EFONT_COLOR_TYPES.forEach((v, i) => assert.equal(word(0xe6afc + 4 * i), v, `SetColorType ${i}`));
  EFONT_OUT_COLOR_TYPES.forEach(([f, o], i) => {
    assert.equal(word(0xe6b18 + 4 * i), f, `SetOutColorType fore ${i}`);
    assert.equal(word(0xe6b34 + 4 * i), o, `SetOutColorType outline ${i}`);
  });
  for (let i = 0; i < TB.TALK_SPEED.length; i += 1) assert.equal(BIN[0xf2f40 - 0x1000 + i], TB.TALK_SPEED[i], `TALK_SPEED[${i}]`);
});

test('T1: the font records are the gft2 MX faces (df1683_0/df1684_0/df1685_0), not the radio pictures', (t) => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'manifest.json'), 'utf8'));
  const by = new Map(manifest.records.map((r) => [r.name, r]));
  assert.deepEqual([by.get('df1683_0').size, by.get('df1684_0').size, by.get('df1685_0').size], [1746, 9866, 4700]);
  // the old staging read manifest INDEX 1683/1684
  assert.equal(manifest.records[1683].name, 'df533_0');
  const recDir = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
  if (fs.existsSync(recDir)) {
    for (const [name, magic] of [['df1683_0', 'gft2'], ['df1684_0', 'gft2']]) {
      const rec = by.get(name);
      const f = fs.readdirSync(recDir).find((x) => x.startsWith(`${String(rec.index).padStart(4, '0')}-`));
      assert.equal(fs.readFileSync(path.join(recDir, f)).subarray(0, 4).toString('latin1'), magic, name);
    }
  }
  const mx = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'font-mx.json'), 'utf8'));
  assert.equal(mx.format, 'roomofprey4-font-mx-v2');
  assert.deepEqual(mx.source.records, ['df1683_0', 'df1684_0', 'df1685_0']);
  if (BIN) assert.equal(crypto.createHash('sha256').update(BIN).digest('hex'), mx.source.binSha256, 'baked from this very guest');
  assert.ok(Object.keys(mx.modes['0']).length > 3500);
});

test('T2/T3: every corpus string pages exactly as EFont::GetByteLenPrintable / GetLineCount (612k cases)', (t) => {
  const V = readJson('layout-vectors.json');
  if (BIN) assert.equal(crypto.createHash('sha256').update(BIN).digest('hex'), V.source.sha256);
  assert.deepEqual([...EFONT_ENG_WIDTHS], V.engWidths20_7e.slice(1), 'MX_fntGetStringWidth 0x21..0x7e (space is the 3 arm)');
  assert.equal(V.engWidths20_7e[0], 3);
  const bad = [];
  V.corpus.forEach((hex, k) => {
    const b = bytesOf(hex);
    const list = [];
    for (const w of V.widths) {
      for (const ln of V.lines) {
        const spans = []; let pos = 0;
        for (let i = 0; i < 400; i += 1) { const n = getByteLenPrintable(b, b.length, pos, w, ln); spans.push(n); if (n <= 0) break; pos += n; }
        list.push(spans);
      }
    }
    for (const w of V.widths) list.push(getLineCount(b, b.length, w));
    if (sha1(JSON.stringify(list)) !== V.spanSha1[k]) bad.push(k);
  });
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length}/${V.corpus.length} strings differ`);
  assert.ok(V.corpus.length > 13000);
  // the explicit samples keep a readable failure mode
  for (const [k, list] of Object.entries(V.spanSample)) assert.ok(Array.isArray(list) && list.length > 0, k);
});

test('T2/T3: GetNextLenEvent / GetNextWordEvent / GetWidth replay the guest (236k cases)', () => {
  const V = readJson('layout-vectors.json');
  const bad = [];
  let n = 0;
  for (const [k, row] of Object.entries(V.eventSha1).map(([kk]) => [kk, null])) {
    void row; void k;
  }
  // regenerate each row from the sample inputs stored with the vectors' inputs (start/cur/flag/width grids)
  for (const kStr of Object.keys(V.eventSha1)) {
    const k = Number(kStr);
    const b = bytesOf(V.corpus[k]);
    const rows = []; const starts = [0]; let pos = 0;
    const spans = (() => { const out = []; let p = 0; for (let i = 0; i < 400; i += 1) { const m = getByteLenPrintable(b, b.length, p, 200, 3); out.push(m); if (m <= 0) break; p += m; } return out; })();
    for (const m of spans.slice(0, -1)) { pos += m; starts.push(pos); }
    for (const st of starts.slice(0, 4)) {
      for (const cur of [0, 1, 2, 3, 7, Math.max(Math.floor(b.length / 2) - st, 0)]) {
        for (const flag of [0, 1]) rows.push(['len', st, cur, flag, getNextLenEvent(b, b.length, st, cur, flag)]);
        rows.push(['word', st, cur, getNextWordEvent(b, b.length, st, cur)]);
      }
      for (const w of [0, 60, 140, 260]) for (const b3 of [0, 1]) rows.push(['gw', st, w, b3, getWidth(b, b.length, st, w, b3)]);
    }
    n += rows.length;
    if (sha1(JSON.stringify(rows)) !== V.eventSha1[kStr]) bad.push(k);
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} strings differ`);
  assert.ok(n > 200000, `${n} cases`);
});

test('T4: EFont::DrawSDKString placement / colour / event stream replays the guest (text, outline, bold)', () => {
  const V = readJson('draw-vectors.json');
  const bad = [];
  for (const r of V.rows) {
    if (r.err) continue;
    const b = bytesOf(V.corpus[r.k]);
    const d = drawSDKString(b, {
      x: 200, y: 60, width: 170, start: r.start, end: r.end, mode: r.mode, fcolor: r.fcol, bcolor: r.bcol,
      sb: r.variant === 'out' ? 1 : 0, fp: r.variant === 'bold' ? 1 : 0, b3: 1, pauseCount: r.pc, mx: { mode: 0, fore: r.fcol, bold: r.bcol },
    });
    const expOps = r.rec.filter((x) => x[0] === 'd').map((x) => [x[1], x[2], x[3], x[4], x[5], x[6], x[7]]);
    const expEv = r.rec.filter((x) => x[0] !== 'd').map((x) => (x[0] === 'pause' ? ['pause', x[2]] : [x[0], x[1]]));
    const gotOps = d.ops.map((p) => [p.i, p.n, p.x, p.y, p.mode, p.fore & 0xffffff, p.bold & 0xffffff]);
    const gotEv = d.events.filter((e) => e.t !== 'outcolor').map((e) => (e.t === 'pause' ? ['pause', e.idx] : [e.t, e.n]));
    if (JSON.stringify([expOps, expEv]) !== JSON.stringify([gotOps, gotEv])) bad.push(`${r.k}/${r.case}`);
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length}/${V.rows.length} cases differ`);
  assert.ok(V.rows.length >= 1500);
});

test('T1/T4: text pixels are identical to the real SDKGraphics::drawMXFont path (RGB565 frames)', () => {
  const V = readJson('pixel-vectors.json');
  const font = createMxFont(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'font-mx.json'), 'utf8')));
  const [W, H] = V.lcd;
  const bad = [];
  for (const r of V.rows) {
    if (r.err) continue;
    const b = bytesOf(V.corpus[r.k]);
    const d = drawSDKString(b, {
      x: 190, y: 30, width: 160, start: 0, end: b.length, mode: r.mode, fcolor: r.fcol, bcolor: r.bcol,
      sb: r.variant === 'out' ? 1 : 0, fp: r.variant === 'bold' ? 1 : 0, b3: 1, pauseCount: 0, mx: { mode: 0, fore: r.fcol, bold: r.bcol },
    });
    const buf = new Uint16Array(W * H).fill(V.bg);
    paintOps565(buf, W, H, font, b, d.ops);
    if (sha1(Buffer.from(buf.buffer)) !== r.sha1) bad.push(`${r.k}/${r.variant}`);
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length}/${V.rows.length} frames differ`);
  assert.ok(V.rows.length >= 800);
});

/** Port replay of one machine run under the generator's key policy (EventMgr frame: TickTextBox, DrawText, key). */
function replayMachine(V, r, st) {
  const b = bytesOf(V.corpus[r.k]);
  const view = TB.sceneView(400, 240, r.map[0], r.map[1]);
  // The EventMgr instance persists across texts (the guest harness reuses one EventMgr too): InitTextBox
  // @0x8579c does not touch the talker motion cells +0x39c/+0x39e, so a look code of one text is still
  // there at the first frame of the next one. The state therefore threads through the runs in order.
  TB.initTextBox(st); st.op = r.op;
  TB.setTextBox(st, { bytes: b, id: 0, mode: r.mode, view });
  st.maxLines = r.maxl; st.lock = r.lock;
  const trace = []; let pf = 0; let last = -1;
  const rowOf = () => [st.mode, st.id, st.start, st.cur, st.plen, st.full, (st.speed << 24) >> 24, st.sctr, st.page, st.lock, st.motion, st.pauseState, st.pauseCount];
  for (let f = 0; f < (V.frames ?? 180); f += 1) {
    TB.tickTextBox(st);
    let ops = [];
    if (TB.isTalkState(st)) {
      const pl = TB.talkPlacement(st, view, 400);
      if (pl) {
        const d = drawSDKString(b, {
          x: pl.x, y: pl.y, width: pl.w, start: st.start, end: st.start + st.cur, mode: pl.i4, fcolor: 0xffffff, bcolor: 0x3b352c,
          sb: 0, fp: 0, b3: 1, pauseCount: st.pauseCount, mx: { mode: 0, fore: 0xffffff, bold: 0x3b352c },
        });
        ops = d.ops.map((p) => [p.i, p.n, p.x, p.y, p.mode, p.fore & 0xffffff, p.bold & 0xffffff]);
        for (const e of d.events) {
          if (e.t === 'speed') TB.setTextSpeed(st, e.n); else if (e.t === 'look') TB.setTalkerMotion(st, e.n); else if (e.t === 'pause') TB.pauseText(st, 1, e.idx);
        }
      }
    }
    const rw = [f, ...rowOf(), sha1(JSON.stringify(ops)).slice(0, 8)];
    pf = st.start === last ? pf + 1 : 1; last = st.start;
    const press = r.policy === 'wait' ? (st.pauseState === 1 || st.cur >= st.plen) : (pf === 2 || st.pauseState === 1 || st.cur >= st.plen);
    if (press) { TB.keyPressedInTextBox(st); rw.push('key'); rw.push(rowOf()); }
    trace.push(rw);
    if (st.id === -1) { trace.push(['closed', f]); break; }
  }
  return trace;
}

test('T5/T6: the EventMgr text machine replays TickTextBox/DrawText/KeyPressedInTextBox frame by frame', () => {
  const V = readJson('machine-vectors.json');
  const bad = [];
  const st = TB.createTextBox();
  for (const r of V.runs) {
    const tr = replayMachine(V, r, st);
    if (sha1(JSON.stringify(tr)) !== r.sha1) {
      let detail = '';
      if (r.trace) {
        let k = 0;
        while (k < Math.min(tr.length, r.trace.length) && JSON.stringify(tr[k]) === JSON.stringify(r.trace[k])) k += 1;
        detail = ` frame ${k}: port ${JSON.stringify(tr[k])} native ${JSON.stringify(r.trace[k])}`;
      }
      bad.push(`k${r.k} op${r.op} mode${r.mode} ${r.policy} ${r.map}${detail}`);
    }
  }
  assert.deepEqual(bad.slice(0, 4), [], `${bad.length}/${V.runs.length} runs differ`);
  assert.ok(V.runs.length >= 300);
});

test('T5: typewriter rate facts (native-run: speed 0 one glyph/frame, speed 1 a word, speed 2 a glyph every 5th frame)', () => {
  const view = TB.sceneView(400, 240, 275, 206);
  const mk = (txt, speed) => {
    const st = TB.createTextBox(); TB.initTextBox(st); st.op = 0x3f;
    TB.setTextBox(st, { bytes: Uint8Array.from(Buffer.from(txt, 'latin1')), id: 0, mode: 5, view });
    st.speed = speed;
    return st;
  };
  const run = (txt, speed, n) => { const st = mk(txt, speed); const o = []; for (let f = 0; f < n; f += 1) { TB.tickTextBox(st); o.push(st.cur); } return o; };
  // the three sequences below were produced by the guest (EventMgr::TickTextBox @0x84a50 under unicorn)
  assert.deepEqual(run('abc def ghi', 0, 6), [1, 2, 3, 5, 6, 7], 'one glyph per frame; the space is skipped within the step');
  assert.deepEqual(run('abc def ghi', 1, 4), [4, 8, 11, 11], 'a word per frame, the delimiter included');
  assert.deepEqual(run('abcdef', 2, 14), [0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2], 'TALK_SPEED[2] = 4: the counter must reach 4 before each glyph');
});
