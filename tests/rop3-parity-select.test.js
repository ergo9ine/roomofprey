/** Pack-3 (RoP3) choice select native parity — EventMgr_setSelect @0x430c8,
 * EventMgr_drawSelect @0x491e0 / drawSelectBar @0x42b54 and
 * EventMgr_checkTouchSelect @0x41dc4 run under unicorn for EVERY corpus
 * select (tools/rop-audit/rop3-select-cpu.py ->
 * tests/fixtures/rop3-parity-select/native-vectors.json), replayed through
 * src/render/rop3/selectbar.js and the select adapter.
 *
 * Findings fixed:
 *   S1 the select opens with NO row highlighted: setSelect stores the cursor
 *      = row count (@0x4328c-0x43298). The first tap on a row only moves the
 *      cursor there (strhne @0x41f10); the second tap posts OK (-5). An OK key
 *      on "none" is ignored (@0x497b4); up/down from "none" lands on row 0
 *      (strh 0 @0x4984c). The port opened on row 0, so ONE tap committed.
 *   S2 the row painter is drawSelectBar: per row a 0x32302d body + 0x404040
 *      check box, the cursor row a 0xa69d90 drop shadow (blend 3), a
 *      0x5a554e-bordered 0xa69d90 body, the CMEff check sprite and a 0x5b5b5b
 *      check box; label text 0x48423f at (x+0x1d, y+6) wrapped at w-0x27.
 *      The port painted the dialogue sheet/divider/white text of
 *      drawTextFrame instead — and in production painted NOTHING: its row
 *      heights waited on a "factor byte" that is HEIGHT_HAN (GOT+0x7b4 =
 *      11, set once by HF_Initialize @0x63ba4).
 *   S3 the close fade (phase 1..7) reads the a1/a2/a3 byte tables @0x9fd90 /
 *      @0x9fd98 / @0x9fda0 (blink fill colour, cursor-row alpha, other rows).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { rop3SelectPopup, rop3SelectDrawPlan, rop3SelectTouch, ROP3_SELECT_BAR } from '../src/render/rop3/selectbar.js';
import { rop3Cells, rop3DrawWalk, rop3DrawGlyph } from '../src/render/rop3/textbox.js';
import { createBitmapFont } from '../src/render/font.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-select', 'native-vectors.json'), 'utf8'));
const GLYPHS = path.join(ROOT, 'public', 'assets3', 'font-glyphs.json');
const font = fs.existsSync(GLYPHS) ? createBitmapFont(JSON.parse(fs.readFileSync(GLYPHS, 'utf8'))) : null;
const [W, H] = V.source.lcd;
const SHOW_Y = V.source.showY;

test('guest words behind S1..S3', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(crypto.createHash('sha256').update(BIN).digest('hex'), V.source.sha256);
  const pins = [
    [0x4328c, 0x03a02002, 'moveq r2,#2 (2-row select: cursor = 2 = none)'],
    [0x43294, 0x13a02003, 'movne r2,#3 (3-row select: cursor = 3 = none)'],
    [0x43298, 0xe1c720b0, 'strh r2,[r7] (_evtNtPopup cursor)'],
    [0x41f10, 0x11c830b0, 'strhne r3,[r8] (a tap on another row moves the cursor)'],
    [0x4984c, 0xe1c870b0, 'strh r7(=0),[r8] (up/down from none -> row 0)'],
    [0x42bc8, 0xe1d380d0, 'ldrsb r8,[r3] (HEIGHT_HAN, GOT+0x7b4) = the row-height factor'],
    [0x42c10, 0xe59fc1f0, 'ldr ip,=0xa69d90 (cursor row fill / shadow)'],
    // [SB-06 C19] the live STimer words the shipped seam now carries
    [0x4331c, 0xe1d220df, 'setSelect: ldrsb r2,[r2,#0xf] (show = operand 1)'],
    [0x43324, 0xe3520001, 'setSelect: cmp r2,#1'],
    [0x4332c, 0x03a02001, 'setSelect: moveq r2,#1'],
    [0x43330, 0xebfffdb0, 'setSelect: bl EventMgr_STimerOn'],
    [0x42a3c, 0xe5c56451, 'STimerOn: strb r6,[em,#0x451] (show)'],
    [0x42a44, 0xe3560000, 'STimerOn: cmp r6,#0'],
    [0x42a64, 0xea006720, 'STimerOn: b GM_LoadImage(i/IMG_STIMER)'],
    [0x49394, 0xe1d321fa, 'drawSelect: ldrsh r2,[r3,#0x1a] (seconds)'],
    [0x493e8, 0xe240003b, 'drawSelect: sub r0,r0,#0x3b (CX-0x3b)'],
    [0x493f4, 0xebfffe5a, 'drawSelect: bl EventMgr_drawSTimer'],
    [0x48dcc, 0xe5d53451, 'drawSTimer: ldrb r3,[r5,#0x451] (show gate)'],
    [0x48dd8, 0xe5953460, 'drawSTimer: ldr r3,[r5,#0x460] (loaded gate)'],
    [0x48de0, 0x1a00004d, 'drawSTimer: bne drawn arm'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
  const tbl = (va) => Array.from({ length: 7 }, (_, k) => BIN[va + k]);
  assert.deepEqual(tbl(0x9fd90), [...ROP3_SELECT_BAR.fade.a1]);
  assert.deepEqual(tbl(0x9fd98), [...ROP3_SELECT_BAR.fade.a2]);
  assert.deepEqual(tbl(0x9fda0), [...ROP3_SELECT_BAR.fade.a3]);
});

function textHash(texts) {
  const set = new Set();
  const ctx = { fillStyle: '', fillRect(x, y) { set.add(`${x},${y},${this.fillStyle.slice(1)}`); } };
  for (const t of texts) {
    for (const g of rop3DrawWalk(rop3Cells(t.label), { x: t.x, y: t.y, width: t.width, pauseSkip: 0x7f, baseColor: '#48423f' }).glyphs) {
      rop3DrawGlyph(ctx, font, g.char, g.x, g.y, g.color);
    }
  }
  const px = [...set].map((q) => q.split(',')).map(([x, y, c]) => [+x, +y, c])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : 1));
  return crypto.createHash('sha1').update(px.map((q) => q.join(',')).join(';')).digest('hex');
}

test('S1: every corpus select opens at the native popup words (x, y arm, rows, cursor = none)', () => {
  assert.ok(V.selects.length >= 60);
  for (const s of V.selects) {
    const p = rop3SelectPopup({ op: s.op, labels: s.labels, lcdW: W, lcdH: H, showY: SHOW_Y });
    assert.deepEqual([p.x, p.y, p.rows, p.width, p.cursorNone], [s.popup.x, s.popup.y, s.popup.rows, s.popup.width, s.popup.cursor], `op${s.op} ${JSON.stringify(s.labels)}`);
  }
});

test('S2/S3: drawSelect call lists (cursor none/0..n-1, fade phases 1..7) and label pixels equal the guest', (t) => {
  for (const s of V.selects) {
    const p = rop3SelectPopup({ op: s.op, labels: s.labels, lcdW: W, lcdH: H, showY: SHOW_Y });
    for (const [k, d] of Object.entries(s.draws)) {
      const phase = k.startsWith('p') ? Number(k.slice(1)) : 0;
      const cursor = k.startsWith('p') ? 0 : Number(k);
      const plan = rop3SelectDrawPlan(p, s.labels, { cursor, phase, timerSeconds: s.popup.timer, CX: W >> 1 });
      assert.deepEqual(plan.calls, d.calls, `op${s.op} ${k} ${JSON.stringify(s.labels)}`);
      if (font) assert.equal(textHash(plan.texts), d.pix, `op${s.op} ${k} label pixels`);
    }
  }
  if (!font) t.diagnostic('font-glyphs.json not staged — label pixels skipped');
});

test('S1: checkTouchSelect over a grid — move on another row, OK on the cursor row, misses inert', () => {
  let n = 0;
  for (const s of V.selects) {
    const p = rop3SelectPopup({ op: s.op, labels: s.labels, lcdW: W, lcdH: H, showY: SHOW_Y });
    for (const [cur, x, y, after, ok] of s.touch) {
      const r = rop3SelectTouch(p, s.labels, cur, x, y);
      assert.deepEqual([r.cursor, r.ok], [after, ok === 1], `op${s.op} cursor ${cur} tap (${x},${y})`);
      n += 1;
    }
  }
  assert.ok(n > 10000, `${n} grid taps`);
});

test('S1: the adapter honours "none": first tap moves, second confirms; OK on none ignored; up/down from none -> row 0', async () => {
  const { createRoP3SelectAdapter } = await import('../src/ui/rop3/select.js');
  const calls = [];
  let selected = 3; // setSelect @0x43298: cursor = row count
  const session = {
    selectState: () => ({ options: [{ labelText: '가' }, { labelText: '나' }, { labelText: '다' }], selected, closePhase: 0, id: 's', opcode: 87 }),
    selectShift: (d) => { calls.push(['shift', d]); selected = Math.max(0, Math.min(2, selected + d)); return {}; },
    selectConfirm: (row, id) => { calls.push(['confirm', row, id]); return {}; },
    selectBack: () => true,
  };
  const a = createRoP3SelectAdapter({ publish: () => {}, session, deviceSize: () => ({ W: 240, H: 400 }), deviceCenter: () => ({ CX: 120, CY: 200 }) });
  a.mount();
  assert.equal(a.handleKey('OK'), 'ignored', 'OK on none (@0x497b4)');
  assert.equal(a.handlePointer(100, 290), 'move', 'first tap on row 0 only moves the cursor');
  assert.equal(selected, 0);
  assert.equal(a.handlePointer(100, 290), 'confirm', 'second tap posts OK');
  selected = 3;
  assert.equal(a.handleKey('up'), 'shift:first');
  assert.equal(selected, 0, 'up from none lands row 0 (strh 0 @0x4984c)');
  assert.deepEqual(calls, [['shift', -3], ['confirm', 0, 's'], ['shift', -3]]);
});

test('STimer: drawSTimer @0x48d64 call list + timeout replay the guest (limits 3..65 s, shown/unshown, a pause window, close phase)', async () => {
  const fsm = await import('node:fs');
  const pathm = await import('node:path');
  const { rop3STimerDraw, rop3STimerSeconds } = await import('../src/render/rop3/selectbar.js');
  const F = pathm.resolve(pathm.dirname(fileURLToPath(import.meta.url)), 'fixtures/rop3-parity-select/stimer-vectors.json');
  const V = JSON.parse(fsm.readFileSync(F, 'utf8'));
  assert.deepEqual(V.image, { name: 'i/IMG_STIMER', w: 80, h: 11 });
  let rows = 0;
  for (const c of V.cases) {
    let pausedAt = null;
    let resumedAt = null;
    for (const [t, calls] of c.rows) {
      if (c.pauseAt !== null && pausedAt === null && t >= c.pauseAt) pausedAt = t;
      if (pausedAt !== null && resumedAt === null && t >= c.pauseAt + 2000) resumedAt = t;
      const elapsed = pausedAt === null ? t : (resumedAt === null ? pausedAt : t - resumedAt + pausedAt);
      const d = rop3STimerDraw({ x: c.x, y: c.y, limitMs: c.secs * 1000, elapsedMs: elapsed, totalSec: c.secs, show: c.show, loaded: c.show === 1, closePhase: c.close, digitW: V.image.w / 10, digitH: V.image.h });
      assert.deepEqual(d.calls, calls, `secs ${c.secs} show ${c.show} (${c.x},${c.y}) pause ${c.pauseAt} close ${c.close} t ${t}`);
      rows += 1;
    }
  }
  assert.ok(rows > 8000);
  // floor seconds: a 10 s select shows 9 one millisecond in and expires with < 1 s left
  assert.equal(rop3STimerSeconds(10000, 1), 9);
  assert.equal(rop3STimerSeconds(10000, 9001), 0);
});

test('STimer: the right softkey (GameMenu over the select) pauses the clock; the next row-cursor frame resumes it', async () => {
  const fsm = await import('node:fs');
  const BIN = fsm.readFileSync(new URL('../.analysis/rop3/native/guest3.arm32', import.meta.url));
  // EventMgr_KeyPressed: ldr r4,[_evtNtPopup,#0x1c]; cmp r4,#0; bne; mov r0,#1; bl EventMgr_STimerPause; ... b GameMenu_OnMsgOpen
  assert.equal(BIN.readUInt32LE(0x49818), 0xe3a00001, 'mov r0,#1 @0x49818');
  assert.equal(((BIN.readUInt32LE(0x4981c) & 0xffffff) << 8 >> 6) + 0x4981c + 8, 0x4288c, 'bl EventMgr_STimerPause @0x4981c');
  const { RoP3GameSession } = await import('../src/game/rop3/vm-rop3.js');
  const { ROP3_PACK } = await import('../src/game/registry.js');
  const map = { id: 0, imageId: 0, doors: [], conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] }, functions: { count: 1, chunks: [{ id: 0, position: 0, length: 6, hex: '570a01020305' }] }, strings: { count: 0, entries: [] } };
  const s = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(0);
  s.moveSelectCursor(-s.select.selected);
  s.advanceGameTime(50); // resume frame
  s.advanceGameTime(3000);
  assert.equal(s.select.timerElapsedMs, 3000);
  assert.equal(s.pauseSelectTimer(), true);
  s.advanceGameTime(50); // the menu closed: this frame resumes, accrues nothing
  assert.equal(s.select.timerElapsedMs, 3000);
  s.advanceGameTime(100);
  assert.equal(s.select.timerElapsedMs, 3100);
});
