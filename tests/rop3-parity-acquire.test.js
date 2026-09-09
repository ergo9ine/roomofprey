/** Pack-3 (RoP3) acquisition popup native parity — EventMgr_setEvtPopup @0x42014
 * + EventMgr_drawEvtPopup @0x42368 under unicorn (tools/rop-audit/rop3-acquire-cpu.py ->
 * tests/fixtures/rop3-parity-acquire/native-vectors.json), replayed through
 * src/render/rop3/acquire.js.
 *
 *   A1 the item / character / keyword / profile acquisition popups were never
 *      painted in pack 3 (the popup wait held for an OK over the bare room).
 *      The guest draws: a 30 % black dim, the 2x2 mirrored GUI-0x16 frame at
 *      CY-0x4a, the type icon, a 0x3b352c divider, the outlined name, the
 *      t/T_GM[type+11] line and the blinking down arrow.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { describeRoP3AcquireDraw, ROP3_ACQUIRE } from '../src/render/rop3/acquire.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-acquire', 'native-vectors.json'), 'utf8'));

test('vectors come from this guest', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  assert.equal(crypto.createHash('sha256').update(BIN).digest('hex'), V.source.sha256);
  assert.equal(BIN.readUInt32LE(0x423a0), 0xe3a0e01e, 'mov lr,#0x1e (30 % dim)');
  assert.equal(BIN.readUInt32LE(0x424c8), 0xe281100b, 'add r1,r1,#0xb (t/T_GM[type + 11])');
});

test('A1: the popup draw list equals drawEvtPopup for all four types at 240x400 and 320x480', () => {
  for (const c of V.cases) {
    const [lcdW, lcdH] = c.lcd;
    const plan = describeRoP3AcquireDraw({ type: c.type, arg: c.arg, item: c.item, lcdW, lcdH });
    const native = c.calls.filter((k) => k[0] !== 'outline').map((k) => (k[0] === 'gmEffect' ? ['gmEffect', k[1], k[2], k[3], k[4], k[5]] : k));
    assert.deepEqual(plan.calls, native, `type ${c.type} @${lcdW}x${lcdH}`);
    const outlines = c.calls.filter((k) => k[0] === 'outline').map((k) => [k[1], k[2], k[4]]);
    assert.deepEqual(plan.texts.filter((x) => x.kind === 'outline').map((x) => [x.x, x.y, x.outline]), outlines, `type ${c.type} name placement`);
    assert.ok(c.textPixels > 0, 'the message line draws');
    const msg = plan.texts.find((x) => x.kind === 'text');
    assert.deepEqual([msg.x, msg.y, msg.rgb], [(lcdW >> 1) - 0xd, (lcdH >> 1) - 0x4a + 0x21, ROP3_ACQUIRE.textRgb]);
  }
});

test('outline text (HF_DrawTextOutlineH2 via ItemData_DrawOutlineTextAnchor) is pixel-final identical', async (t) => {
  const GL = path.join(ROOT, 'public', 'assets3', 'font-glyphs.json');
  if (!fs.existsSync(GL)) return t.skip('font-glyphs.json not staged');
  const { createBitmapFont } = await import('../src/render/font.js');
  const { rop3Cells, rop3DrawWalk, rop3DrawOutlineGlyphs } = await import('../src/render/rop3/textbox.js');
  const font = createBitmapFont(JSON.parse(fs.readFileSync(GL, 'utf8')));
  assert.ok(V.outline.length >= 10);
  for (const o of V.outline) {
    const fin = new Map();
    const ctx = { fillStyle: '', fillRect(x, y) { fin.set(`${x},${y}`, this.fillStyle.slice(1)); } };
    // HF_DrawItemTextOutlineH2 @0x6628c clears _applyColorChange: escapes draw as glyphs
    const w = rop3DrawWalk(rop3Cells(o.text), { x: o.x, y: o.y, width: 240, anchor: o.anchor, pauseSkip: 0x7f, baseColor: '#ffffff', colorEscapes: false });
    rop3DrawOutlineGlyphs(ctx, font, w.glyphs, '#36342c');
    const keys = [...fin.keys()].map((k) => k.split(',').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const h = crypto.createHash('sha1').update(keys.map(([x, y]) => `${x},${y},${fin.get(`${x},${y}`)}`).join(';')).digest('hex');
    assert.equal(h, o.sha1, `${o.text} anchor ${o.anchor}`);
  }
});

test('op57 text popup: the draw list equals setTextPopup + drawText mode 4 for every corpus pair at 240x400 and 320x480', async () => {
  const { describeRoP3TextPopupDraw } = await import('../src/render/rop3/acquire.js');
  assert.ok(V.textPopup.length >= 60);
  for (const c of V.textPopup) {
    const [lcdW, lcdH] = c.lcd;
    const plan = describeRoP3TextPopupDraw({ lcdW, lcdH, title: c.title, body: c.body });
    const native = c.calls.map((k) => (k[0] === 'gmEffect' ? ['gmEffect', k[1], k[2], k[3], k[4], k[5]] : k));
    assert.deepEqual(plan.calls, native, `${c.lcd} ${c.title}/${c.body}`);
    assert.ok(c.pixels > 0);
  }
});

test('op57 text popup: title + body (HF_DrawItemTextOutlineH2, centred, outline 0x3b352c) are framebuffer-identical', async (t) => {
  const GL = path.join(ROOT, 'public', 'assets3', 'font-glyphs.json');
  if (!fs.existsSync(GL)) return t.skip('font-glyphs.json not staged');
  const { createBitmapFont } = await import('../src/render/font.js');
  const { rop3Cells, rop3DrawWalk, rop3DrawOutlineGlyphs } = await import('../src/render/rop3/textbox.js');
  const { describeRoP3TextPopupDraw } = await import('../src/render/rop3/acquire.js');
  const { rop3Css565 } = await import('../src/render/rop3/prim565.js');
  const font = createBitmapFont(JSON.parse(fs.readFileSync(GL, 'utf8')));
  const w565 = (css) => { const v = parseInt(css.slice(1), 16); return (((v >> 16) >> 3) << 11) | ((((v >> 8) & 0xff) >> 2) << 5) | ((v & 0xff) >> 3); };
  let n = 0;
  for (const c of V.textPopupFb) {
    const fb = new Map();
    const ctx = { fillStyle: '', fillRect(x, y) { if (x >= 0 && y >= 0 && x < 240 && y < 400) fb.set(y * 240 + x, w565(this.fillStyle)); } };
    const plan = describeRoP3TextPopupDraw({ lcdW: 240, lcdH: 400, title: c.title, body: c.body });
    for (const tx of plan.texts) {
      const hex = (v) => `#${v.toString(16).padStart(6, '0')}`;
      const w = rop3DrawWalk(rop3Cells(tx.text), { x: tx.x, y: tx.y, width: tx.width, anchor: tx.anchor, pauseSkip: 0x7f, baseColor: rop3Css565(hex(tx.rgb)), colorEscapes: false });
      rop3DrawOutlineGlyphs(ctx, font, w.glyphs, rop3Css565(hex(tx.outline)), rop3Css565);
    }
    const keys = [...fb.keys()].sort((a, b) => a - b);
    const h = crypto.createHash('sha1').update(keys.map((k) => `${k % 240},${Math.trunc(k / 240)},${fb.get(k).toString(16).padStart(4, '0')}`).join(';')).digest('hex');
    assert.equal(keys.length, c.pixels, `${c.title}/${c.body} pixel count`);
    assert.equal(h, c.sha1, `${c.title}/${c.body}`);
    n += 1;
  }
  assert.ok(n >= 30);
});

test('battle line: HF_DrawItemTextOutlineH2ForPanicR (outline 0x111111, 0xc7c1b8) over every op44/45 string is framebuffer-identical', async (t) => {
  const GL = path.join(ROOT, 'public', 'assets3', 'font-glyphs.json');
  if (!fs.existsSync(GL)) return t.skip('font-glyphs.json not staged');
  const { createBitmapFont } = await import('../src/render/font.js');
  const { rop3Cells, rop3DrawWalk, rop3DrawOutlineGlyphs, rop3SpanPanic } = await import('../src/render/rop3/textbox.js');
  const { rop3Css565 } = await import('../src/render/rop3/prim565.js');
  const font = createBitmapFont(JSON.parse(fs.readFileSync(GL, 'utf8')));
  const w565 = (css) => { const v = parseInt(css.slice(1), 16); return (((v >> 16) >> 3) << 11) | ((((v >> 8) & 0xff) >> 2) << 5) | ((v & 0xff) >> 3); };
  assert.ok(V.battleTextFb.length >= 130);
  for (const c of V.battleTextFb) {
    const cells = rop3Cells(c.text);
    assert.equal(rop3SpanPanic(cells, 0, c.width, c.lines), c.end, `${c.text} page span`);
    const fb = new Map();
    const ctx = { fillStyle: '', fillRect(x, y) { if (x >= 0 && y >= 0 && x < 240 && y < 400) fb.set(y * 240 + x, w565(this.fillStyle)); } };
    // the ForPanicR walk keeps the t/CTT colour escapes live (unlike HF_DrawItemTextOutlineH2)
    const w = rop3DrawWalk(cells, { start: 0, end: c.end, x: 30, y: 202, width: c.width, anchor: 0, pauseSkip: 0x7f, baseColor: rop3Css565('#c7c1b8'), colorEscapes: true });
    rop3DrawOutlineGlyphs(ctx, font, w.glyphs, rop3Css565('#111111'), rop3Css565);
    const keys = [...fb.keys()].sort((a, b) => a - b);
    const h = crypto.createHash('sha1').update(keys.map((k) => `${k % 240},${Math.trunc(k / 240)},${fb.get(k).toString(16).padStart(4, '0')}`).join(';')).digest('hex');
    assert.equal(keys.length, c.pixels, `${c.text} pixel count`);
    assert.equal(h, c.sha1, c.text);
  }
});
