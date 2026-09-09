/** Pack-4 native parity (`[rop4-parity-saves]`): the STAFF ROLL (op43: LoadStaff / DrawStaff / KeyStaff / FreeStaff).
 *
 *  Vectors: `tools/rop-audit/rop4-credits-cpu.py` runs the REAL `EventMgr::LoadStaff @0x83630`, `KeyStaff @0x7e720`
 *  and `DrawStaff @0x81e2c` (-> `FreeStaff @0x7ff90`) under Unicorn with only the text / sprite leaves stubbed and
 *  recorded (EFont::DrawSDKString, GrpMgr::DrawFillRectAlphaRGB, UM_Load/FreeMultiTextChunk, GetLineCount) and writes
 *  `tests/fixtures/rop4-parity-saves/credits-vectors.json`; replayed here against `src/render/rop4/credits.js`.
 *
 *  Findings the old model got wrong (all pinned below):
 *   - the FAST frame (key release) adds idiv(max, base) = 5 to the counter, the normal frame adds 1;
 *   - the roll CANNOT be skipped: `KeyReleased @0x861f0` diverts every key release to `KeyStaff` while staffBusy is set;
 *   - the eight band rects are mapped (`rop4CreditsBandRects`), the text draw is `DrawSDKString(x = m2 + m6/2, y = scrollY,
 *     width = m6, ..., mode 1, 0x00ffffff, -1, 0, 0, 0)`;
 *   - the threshold uses the REAL `EFont::GetLineCount` (192 `;`-terminated lines, not the 193 split rows).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createRoP4CreditsState, stepRoP4Credits, rop4CreditsBandRects, rop4CreditsRollFromText, rop4CreditsNativeLineCount,
  rop4CreditsLayout, paintRoP4CreditsFrame565, rop4CreditsThreshold,
} from '../src/render/rop4/credits.js';
import { createMxFont, createCp949Encoder } from '../src/render/rop4/mxtext.js';
import { createSurface4 } from '../src/render/rop4/prim565.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const hex = (n) => n.toString(16).padStart(8, '0');
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const fx = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-saves', 'credits-vectors.json'), 'utf8'));
const tko = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'data', 't_ko.json'), 'utf8'));
const fontJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'font-mx.json'), 'utf8'));

const roll = rop4CreditsRollFromText(tko.strings[235]);
const stateFor = (sc) => createRoP4CreditsState({
  roll,
  metrics: { m2: sc.cam.frameX, m4: sc.cam.frameY, m6: sc.cam.frameW, m8: sc.cam.frameH },
  lineCount: sc.lines,
});

test('native words: the fast path counts idiv(max, base), the normal path counts 1 (DrawStaff @0x81ec0 / @0x8206c)', () => {
  assert.equal(hex(u32(0x81ec0)), 'e1520c01', 'cmp r2,r1,lsl #24 — step == max?');
  assert.equal(hex(u32(0x81ecc)), '0a000066', 'beq @0x8206c — the FAST path');
  assert.equal(hex(u32(0x81edc)), 'e2822001', 'normal path: add r2,r2,#1');
  assert.equal(hex(u32(0x81ee0)), 'e18820b3', 'strh r2,[r8,#0x786] — the counter');
  assert.equal(hex(u32(0x8207c)), 'e5c83780', 'fast: strb r3,[r8,#0x780] — step := base');
  assert.equal(branchTarget(0x82084), 0xe09dc, 'fast: bl __aeabi_idiv(step, base)');
  assert.equal(hex(u32(0x8208c)), 'e0803003', 'fast: add r3,r0,r3 — counter += quotient');
  assert.equal(hex(u32(0x82090)), 'e18830b6', 'fast: strh r3,[r8,#0x786]');
});

test('native words: the roll cannot be skipped — KeyReleased diverts every key to KeyStaff while staffBusy is set', () => {
  assert.equal(hex(u32(0x862a4)), 'e5d4277c', 'ldrb r2,[r4,#0x77c] — staffBusy');
  assert.equal(hex(u32(0x862a8)), 'e3520000', 'cmp r2,#0');
  assert.equal(hex(u32(0x862ac)), '1a000027', 'bne @0x86350');
  assert.equal(branchTarget(0x8635c), 0x7e720, '@0x86350: b EventMgr::KeyStaff — the key value is never inspected');
  // the ONLY writer of the skip latch [+0x7c5] = 1 is the arm that sits AFTER that divert
  assert.equal(hex(u32(0x86338)), 'e5c437c5', 'strb r3,[r4,#0x7c5] (skip latch := 1) @0x86338');
  assert.ok(0x86338 > 0x862ac, 'the latch arm @0x86338 is only reachable past the staffBusy divert @0x862ac');
  assert.equal(branchTarget(0x8b660), 0x7e72c, 'op43 case: bl StopSkip (clears the latch at the roll start)');
  assert.equal(hex(u32(0x7e72c)), 'e3a03000', 'StopSkip mov r3,#0');
  assert.equal(hex(u32(0x7e730)), 'e5c037c5', 'StopSkip strb r3,[r0,#0x7c5]');
});

test('native words: DrawStaff draws the centred string with b3 = 0 and frees at counter >= threshold', () => {
  assert.equal(branchTarget(0x81f5c), 0x7c6d8, 'bl EFont::DrawSDKString');
  assert.equal(hex(u32(0x81f10)), 'ebffced0', 'bl SDKString::length (the end index)');
  assert.equal(branchTarget(0x82068), 0x7ff90, 'completion: b FreeStaff');
  assert.equal(hex(u32(0x82050)), 'aa000001', 'bge — counter >= threshold');
});

for (const sc of fx.scenarios) {
  test(`Unicorn vectors [${sc.name}]: LoadStaff arms scroll / threshold from the live camera frame`, () => {
    const st = stateFor(sc);
    const L = sc.load.state;
    assert.equal(L.busy, 1);
    assert.deepEqual([L.step, L.base, L.max], [3, 3, 15]);
    assert.equal(L.scrollY, sc.cam.frameH, 'scrollY := [cam+8] (@0x83690-@0x8369c)');
    assert.equal(st.scrollY, L.scrollY);
    assert.equal(L.threshold, rop4CreditsThreshold(sc.lines, sc.cam.frameH), 'sdiv(16L + M8 - 5, base)');
    assert.equal(st.threshold, L.threshold);
    assert.deepEqual(sc.load.log.find((e) => e[0] === 'lineCount'), ['lineCount', sc.textLen, sc.cam.frameW], 'GetLineCount(end, width = [cam+6])');
  });

  test(`Unicorn vectors [${sc.name}]: per-frame scroll / counter / completion replay`, () => {
    let st = stateFor(sc);
    let freedAt = null;
    for (const f of sc.frames) {
      const { state, events } = stepRoP4Credits(st, { held: f.key });
      st = state;
      assert.equal(st.scrollY, f.state.scrollY, `frame ${f.n}: scrollY`);
      assert.equal(st.counter, f.state.counter, `frame ${f.n}: counter`);
      assert.equal(events.includes('free'), f.freed, `frame ${f.n}: FreeStaff`);
      if (f.freed) { freedAt = f.n; break; }
    }
    assert.equal(freedAt, sc.freedAtFrame);
  });

  test(`Unicorn vectors [${sc.name}]: the drawn frame = black fill, centred text call, eight band rects`, () => {
    const st0 = stateFor(sc);
    const metrics = st0.metrics;
    const bands = rop4CreditsBandRects(metrics);
    let st = st0;
    for (const f of sc.frames) {
      st = stepRoP4Credits(st, { held: f.key }).state;
      if (!f.calls) continue;
      const draws = f.calls.filter((c) => c.kind === 'fill' || c.kind === 'text');
      const [fill, text, ...rest] = draws;
      assert.deepEqual([fill.x, fill.y, fill.w, fill.h, fill.argb], [sc.cam.frameX, sc.cam.frameY, sc.cam.frameW, sc.cam.frameH, 0xff000000], `frame ${f.n}: black frame fill`);
      assert.equal(text.x, sc.cam.frameX + (sc.cam.frameW >> 1), 'text x = [m2] + ([m6] >> 1)');
      assert.equal(text.y, st.scrollY, 'text y = scrollY');
      assert.equal(text.width, sc.cam.frameW);
      assert.deepEqual([text.start, text.count, text.end, text.mode, text.fcolor, text.bcolor, text.sb, text.fp, text.b3], [0, 0, sc.textLen, 1, 0xffffff, -1, 0, 0, 0],
        'DrawSDKString(start 0, count 0, end len, centre, white, -1, no outline / bold / controls)');
      assert.equal(rest.length, 8, 'eight band rects');
      rest.forEach((r, k) => {
        assert.deepEqual([r.x, r.y, r.w, r.h], [bands[k].x, bands[k].y, bands[k].w, bands[k].h], `frame ${f.n}: band ${k} rect`);
        assert.equal(r.argb >>> 24, bands[k].alpha, `frame ${f.n}: band ${k} alpha`);
        assert.equal(r.argb & 0xffffff, 0, 'black');
      });
    }
  });
}

test('the staged t_ko string 235 is the roll; the real GetLineCount counts 192 lines (not the 193 split rows)', () => {
  assert.equal(roll.rows.length, 193);
  const font = createMxFont(fontJson);
  const bytes = createCp949Encoder(font)(roll.text);
  assert.equal(bytes.length, 1304);
  assert.equal(rop4CreditsNativeLineCount(bytes, 360), 192, 'EFont::GetLineCount @0x7c464: 192 `;`-terminated lines, nothing wraps at width 360');
  const st = createRoP4CreditsState({ roll, metrics: { m2: 0, m4: 0, m6: 360, m8: 240 }, lineCount: 192 });
  assert.equal(st.threshold, 1102, 'sdiv(16*192 + 240 - 5, 3) — the Unicorn device vector');
});

test('the roll lays out once and paints glyphs through the black frame, the HUD strip and the band fade', () => {
  const font = createMxFont(fontJson);
  const bytes = createCp949Encoder(font)(roll.text);
  const metrics = { m2: 0, m4: 0, m6: 360, m8: 240 };
  const layout = rop4CreditsLayout(bytes, metrics);
  const st = createRoP4CreditsState({ roll, metrics, lineCount: 192 });
  // glyphs mid-screen (the '$Staff&' title row is red 0xa32d24 then white)
  const mid = createSurface4(400, 240);
  const out = paintRoP4CreditsFrame565(mid, { ...st, scrollY: 100 }, { font, layout });
  assert.ok(out.glyphs > 20, `glyph pixels painted (${out.glyphs})`);
  const r5 = (v) => (v >> 11) & 31;
  let midMaxR = 0;
  for (let y = 96; y < 128; y += 1) for (let x = 0; x < 360; x += 1) midMaxR = Math.max(midMaxR, r5(mid.px[y * 400 + x]));
  assert.ok(midMaxR >= 0x14, `the title glyph keeps its red ink mid-screen (r5=${midMaxR})`);
  // the right 40 px (the HUD strip) stay black: DrawStaff fills only the 360-wide frame, PreRender blacked the rest
  for (let y = 0; y < 240; y += 1) for (let x = 360; x < 400; x += 1) assert.equal(mid.px[y * 400 + x], 0);
  // the same row scrolled into the TOP band (rows 0..15, alpha 0xa5) is faded to ~35 % of its ink
  const top = createSurface4(400, 240);
  paintRoP4CreditsFrame565(top, { ...st, scrollY: 100 - 100 + 2 }, { font, layout });
  let topMaxR = 0;
  for (let y = 0; y < 16; y += 1) for (let x = 0; x < 360; x += 1) topMaxR = Math.max(topMaxR, r5(top.px[y * 400 + x]));
  assert.ok(topMaxR > 0, 'the faded glyph is still visible');
  assert.ok(topMaxR < midMaxR * 0.6, `the top band darkens the ink (${topMaxR} vs ${midMaxR})`);
  // deterministic
  const again = createSurface4(400, 240);
  paintRoP4CreditsFrame565(again, { ...st, scrollY: 100 }, { font, layout });
  assert.deepEqual(Array.from(again.px), Array.from(mid.px));
});
