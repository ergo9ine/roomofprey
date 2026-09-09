/** Pack-2 (RoP2) dialogue-text native parity — the EventMgr textbox machine,
 * the HF drawer and the drawTextFrame chrome, pinned to the guest:
 *   .analysis/rop2/native/assets/guest/libroomofprey2.arm32
 *
 * Findings fixed (each cited to its instructions):
 *   D1 DSC sheet / name tag / SKIP chrome / ▼ hang on the drawText FLAG
 *      (mode <= 1, @0x3cc58-0x3cc60), not on +0xbe: `bne @0x3c85c` tests the
 *      flags of `cmp r2,#0 @0x3c848` (the `ldrb [+0xbe] @0x3c858` between them
 *      sets none). +0xbe only fades them in and decays on EVERY drawTextFrame
 *      call (@0x3c9b8-0x3c9c0).
 *   D2 typing takes TWO printable glyphs per frame (HF_GetNextLen: the second
 *      glyph returns, `cmp sl,#1 @0x526b0/@0x526c4`), option row 6 (단어)
 *      selects HF_GetNextWord (`ldrb [_iOptionSel,#6] @0x3d180`).
 *   D3 the pause char 0x60 stops the draw (`cmp r0,#0x60 @0x554a4` →
 *      EventMgr_PauseText(1)) and freezes typing until an OK releases it
 *      (@0x3d228 → PauseText(0)); 1933 corpus strings carry it.
 *   D4 op37/41/42 boxes with a dwell byte != 1 ignore OK (+0x78 > 0,
 *      `ble @0x3d214`) and close themselves dwell frames after the whole
 *      string is typed (`subge @0x3de9c`).
 *   D5 per-mode frame Y / anchor (EventMgr_drawText jump table, modes 1, 3,
 *      5..8 were all painted at the mode-0 origin).
 *   D6 an overflowing space is dropped, never the next line's first glyph.
 *   D7 name tag: side from face slot A / setPrintPDir (not id > 99); ids
 *      > 100 draw t/T_GM[33] "? ? ?" (`mov r1,#0x21 @0x3b7c8`).
 *   D8 +0xbe = 2 only when a face enters an EMPTY slot A (@0x3e1f0/0x3e1f8).
 *   D9 faces: left-side slots draw action+11 (`addeq r2,r2,#0xb @0x3ce10`).
 * The golden vectors (fixtures/rop2-parity-dialogue-text/native-vectors.json)
 * were produced by emulating the guest routines themselves (unicorn).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { layoutRoP2Text } from '../src/render/rop2/text.js';
import {
  rop2NativeLineCount, rop2NextLen, rop2NextWord, rop2DrawWalk,
  rop2OpenTextBox, rop2TextBoxTick, rop2TextBoxKey, rop2TextBoxDrawPlan, rop2TextBoxPageCount,
} from '../src/render/rop2/textbox.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createRoP2Boot, rop2SceneBackdropId } from '../src/game/rop2/boot.js';
import { rop2MapViewRect, rop2DpRect } from '../src/game/rop2/cursor2.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const VECTORS = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-dialogue-text', 'native-vectors.json'), 'utf8'));
const ASSETS2 = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS2, 'maps.json')) && fs.existsSync(path.join(ASSETS2, 'sprites.json'));

// .text/.rodata are identity-mapped in this ELF (sh_addr == sh_offset).
const word = (addr) => BIN.readUInt32LE(addr);

/** CP949 byte offset of a code-unit index (wide chars are two bytes). */
function byteOf(text, i) {
  let n = 0;
  for (let k = 0; k < Math.min(i, text.length); k += 1) n += text.charCodeAt(k) > 0x7f ? 2 : 1;
  return n + Math.max(0, i - text.length);
}

test('guest words behind the fixes (D1..D9)', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x3c848, 0xe3520000, 'cmp r2,#0 — the drawTextFrame FLAG test'],
    [0x3c858, 0xe5da30be, 'ldrb r3,[sl,#0xbe] — sets no flags'],
    [0x3c85c, 0x1a00005a, 'bne 0x3c9cc — branches on the FLAG'],
    [0x3c9bc, 0xc2422001, 'subgt r2,r2,#1 — +0xbe decays every call'],
    [0x3c9c0, 0xc5c320be, 'strbgt r2,[r3,#0xbe]'],
    [0x3cc58, 0xe3520001, 'cmp r2,#1 — flag = (mode <= 1)'],
    [0x3cc60, 0xd3a02001, 'movle r2,#1'],
    [0x526b0, 0xe35a0001, 'HF_GetNextLen: cmp sl,#1 (ASCII 2nd glyph)'],
    [0x526c4, 0xe35a0001, 'HF_GetNextLen: cmp sl,#1 (wide 2nd glyph)'],
    [0x526d8, 0xe2640002, 'rsb r0,r4,#2 — returns past the 2nd wide glyph'],
    [0x3d180, 0xe5d33006, 'ldrb r3,[_iOptionSel,#6] — word mode'],
    [0x3d1bc, 0xe3520029, 'cmp #0x29 — op41 lands the page'],
    [0x554a4, 0xe3500060, 'cmp r0,#0x60 — the pause char in the drawer'],
    [0x3d20c, 0xe5942078, 'ldr r2,[r4,#0x78] — the dwell lock'],
    [0x3d214, 0xda000000, 'ble — keys pass only while +0x78 <= 0'],
    [0x3d228, 0xe3530001, 'cmp pause state,#1 — OK releases a pause'],
    [0x3de9c, 0xa2433001, 'subge r3,r3,#1 — dwell counts once typed'],
    [0x3b760, 0xe3530064, 'cmp name,#0x64'],
    [0x3b7c8, 0xe3a01021, 'mov r1,#0x21 — t/T_GM[33]'],
    [0x3b7cc, 0xe3a00001, 'mov r0,#1 — bank 1 = t/T_GM'],
    [0x3b690, 0xe2539000, 'subs sb,r3,#0 — side byte 0 = right arm'],
    [0x3e1f0, 0xe3a03002, 'mov r3,#2 — empty-slot-A arm'],
    [0x3e1f8, 0xe5c530be, 'strb r3,[r5,#0xbe] — the only +0xbe := 2'],
    [0x3ce10, 0x0282200b, 'addeq r2,r2,#0xb — left faces draw action+11'],
    [0x3c608, 0xe2422028, 'op37/41 wrap lcdW-0x28'],
    [0x3c660, 0xe04727c2, 'default wrap lcdW-2*10'],
    [0x3c678, 0xe2422032, 'mode-4 wrap lcdW-0x32'],
    [0x3e4cc, 0xe3a02005, 'op37/41 +0xa8 = 5'],
    [0x3e58c, 0xe3a03003, 'op42 +0xa8 = 3'],
    [0x3e468, 0xe3a03002, 'op44 +0xa8 = 2'],
    [0x39efc, 0xe3520004, 'DnArrow blink: lit while MainFrame%10 <= 4'],
    [0x3caec, 0xe2400011, 'mode-4 ▼ at lcdW-0x11'],
    [0x3fdf4, 0xebfff363, 'EventMgr_Render: drawText …'],
    [0x3fc04, 0xebfff73c, '… then drawSelect (the select body box sits under the bars)'],
    [0x3c710, 0xebffffa3, 'setSelect → setTextBox(op[1], 0): the select body box'],
  ];
  for (const [addr, w, why] of pins) assert.equal(word(addr), w, `${addr.toString(16)}: ${why}`);
  assert.equal(crypto.createHash('sha256').update(BIN).digest('hex'), VECTORS.source.sha256, 'golden vectors come from this very guest');
});

test('D2/D3: HF_GetNextLen / HF_GetNextWord / HF_GetLineCount equal the emulated guest on the vectors', () => {
  for (const c of VECTORS.cases) {
    const t = c.text;
    const byteLen = byteOf(t, t.length);
    const seq = [];
    for (let cur = 0, g = 0; g < 400; g += 1) {
      const v = rop2NextLen(t, 0, cur);
      seq.push(v);
      if (v >= byteLen || v === cur) break;
      cur = v;
    }
    assert.deepEqual(seq, c.nextLen, `${c.label}: nextLen`);
    const words = [];
    for (let cur = 0, g = 0; g < 400; g += 1) {
      const v = rop2NextWord(t, 0, cur);
      words.push(v);
      if (v >= byteLen || v === cur) break;
      cur = v;
    }
    assert.deepEqual(words, c.nextWord, `${c.label}: nextWord`);
    for (const [w, n] of Object.entries(c.lineCount)) assert.equal(rop2NativeLineCount(t, Number(w)), n, `${c.label}: lineCount@${w}`);
  }
});

test('D3/D6: the HF_DrawTextAnchorH2 walk (anchors 0/1/2, pause stop) equals the emulated drawer', () => {
  for (const c of VECTORS.cases) {
    const byteLen = byteOf(c.text, c.text.length);
    for (const d of c.draw) {
      const walk = rop2DrawWalk(c.text, {
        start: 0, end: byteLen, width: d.width, anchor: d.anchor, x: d.x, y: 50, pauseSkip: d.pauseSkip,
      });
      assert.deepEqual(walk.glyphs.map((g) => [g.x, g.y, g.rawIndex]), d.glyphs, `${c.label}: anchor ${d.anchor} skip ${d.pauseSkip}`);
      assert.equal(walk.pauseHit, d.paused, `${c.label}: pause stop (anchor ${d.anchor})`);
    }
  }
});

test('D2/D3/D4: the textbox machine replays the emulated tickMovie/keyPressedInTextBox traces frame by frame', () => {
  for (const c of VECTORS.cases) {
    const m = c.machine;
    const tb = rop2OpenTextBox({ raw: c.text, op: m.op, width: m.width, maxLines: m.maxLines, dwell: m.dwell });
    const trace = [];
    for (let f = 0; f < m.frames; f += 1) {
      let closed = rop2TextBoxTick(tb, { wordMode: m.word }).close;
      let keyVerdict = null;
      if (!closed && m.keys.includes(f)) {
        keyVerdict = rop2TextBoxKey(tb, { wordMode: m.word });
        closed = keyVerdict === 'close';
        // S01-V03: EventMgr_keyPressedInTextBox @0x3d1f8 never arms _iPauseState = 1;
        // only HF_DrawTextAnchorH2 @0x55de4 -> EventMgr_PauseText(1) @0x3981c does.
        if (keyVerdict && keyVerdict !== 'ignored') assert.notEqual(tb.pauseState, 1);
      }
      if (closed) { trace.push([f, 'closed']); break; }
      // The recorded fixture ran HF_DrawTextAnchorH2 after keyPressedInTextBox on key frames.
      const drawnPauseState = keyVerdict && rop2DrawWalk(tb.raw, {
        start: tb.pageStart, end: tb.pageStart + tb.cursor, width: tb.width, pauseSkip: tb.pauseSkip,
      }).pauseHit ? 1 : tb.pauseState;
      trace.push([f, tb.pageStart, tb.cursor, tb.pageLen, drawnPauseState, tb.pauseSkip, tb.dwell]);
    }
    assert.deepEqual(trace, m.trace, `${c.label}: op${m.op} dwell ${m.dwell} word ${m.word}`);
  }
});

test('D6: an overflowing space is dropped at the break (layoutRoP2Text agrees with the span counter)', () => {
  // 19 wide glyphs fill 209px of a 220 box; the space would need pen+5 = 214
  // (fits), the 20th glyph pen+10 = 225 does not — so craft the overflow on
  // the SPACE: 20 glyphs = 220px, then ' ' needs 225 > 220.
  const text = '가나다라마바사아자차카타파하가나다라마바 사아자';
  const laid = layoutRoP2Text(text, { width: 220, maxLines: 9 });
  const line2 = laid.pages[0].lines[1];
  assert.equal(line2.items[0].char, '사', 'the new line starts on the glyph after the dropped space');
  assert.equal(line2.items[0].x, 0);
  const walk = rop2DrawWalk(text, { width: 220, pauseSkip: Infinity });
  assert.deepEqual(walk.glyphs.filter((g) => g.line === 1).map((g) => g.char).join(''), '사아자');
});

test('D5: drawText frame Y / drawTextFrame anchor per mode on a 240x400 LCD', () => {
  const box = (mode, raw = '가나다;라마', extra = {}) => {
    const tb = rop2OpenTextBox({ raw, op: extra.op ?? null, mode, width: 220, maxLines: 3 });
    rop2TextBoxTick(tb);
    tb.cursor = tb.pageLen;
    return rop2TextBoxDrawPlan(tb, { lcdW: 240, lcdH: 400 });
  };
  const at = (p) => [p.flag, p.frameY, p.text.x, p.text.y, p.text.anchor];
  assert.deepEqual(at(box(0)), [true, 326, 10, 335, 0], 'mode 0: H-74 (@0x3cc80), left at 10');
  assert.deepEqual(at(box(1)), [true, 2, 10, 11, 0], 'mode 1 (op45): y 2 (@0x3cca0) — a full-screen sheet');
  // mode 2: n = HF_GetLineCount@(lcdW-14) = 2 → CY - ((32-5)>>1) = 187
  assert.deepEqual(at(box(2)), [false, 187, 120, 196, 1], 'mode 2 (op37/41): centred on CX');
  assert.deepEqual(at(box(3)), [false, 326, 230, 335, 2], 'mode 3: right at lcdW-10');
  const m4 = box(4);
  assert.deepEqual(at(m4), [false, 152, 120, 165, 1], 'mode 4 (op44): CY-48, text +4');
  assert.deepEqual(m4.popup, { x: 0, y: 152, w: 240, h: 50, style: 1, alphaPct: 60 });
  assert.deepEqual(m4.marker, { kind: 'arrow', x: 223, y: 185 }, 'mode-4 ▼ at (lcdW-17, textY+20) (@0x3cad8-0x3caf8)');
  assert.deepEqual(at(box(5)), [false, 273, 10, 282, 0], 'mode 5 (op42 +0): showY+showH-77, left');
  assert.deepEqual(at(box(6)), [false, 273, 120, 282, 1], 'mode 6 (op42 +1): centred');
  assert.deepEqual(at(box(7)), [false, 273, 230, 282, 2], 'mode 7 (op42 +2): right');
  // mode 8: showY+showH-19-16*(+0x94): one line → 315
  assert.deepEqual(at(box(8, '{엔딩1& [위험한 선구안]')), [false, 315, 230, 324, 2], 'mode 8 (op42 +3): right, above the view bottom');
  assert.deepEqual(box(0).marker, { kind: 'arrow', x: 226, y: 385 }, 'flag box fully typed: ▼ at (lcdW-14, lcdH-15)');
});

test('D3: a pause stops the draw, freezes typing, shows drawContinue, and one OK releases it', () => {
  const tb = rop2OpenTextBox({ raw: '가나다.` 라마바', op: 39, mode: 0, width: 220, maxLines: 3 });
  let step;
  for (let f = 0; f < 10; f += 1) step = rop2TextBoxTick(tb);
  assert.equal(step.paused, true, 'the typed range crossed the pause: PauseText(1)');
  const frozen = tb.cursor;
  rop2TextBoxTick(tb);
  assert.equal(tb.cursor, frozen, 'tickTextBox does not step while the pause state is 1 (@0x3dcc0)');
  const plan = rop2TextBoxDrawPlan(tb, { lcdW: 240, lcdH: 400 });
  assert.equal(plan.glyphs.map((g) => g.char).join(''), '가나다.', 'nothing past the pause is drawn');
  assert.equal(plan.marker?.kind, frozen < tb.pageLen ? 'continue' : 'arrow');
  assert.equal(rop2TextBoxKey(tb), 'unpause', 'the OK is swallowed by the pause');
  for (let f = 0; f < 10; f += 1) rop2TextBoxTick(tb);
  assert.equal(rop2TextBoxDrawPlan(tb, { lcdW: 240, lcdH: 400 }).glyphs.map((g) => g.char).join(''), '가나다. 라마바', 'the pen>0 space is a (blank) HF cell');
  assert.equal(rop2TextBoxKey(tb), 'close');
});

test('D4: an op41 dwell box ignores OK and closes itself dwell frames after it is typed', () => {
  const tb = rop2OpenTextBox({ raw: '환풍구 나사를 풀 방법은?', op: 41, mode: 2, width: 200, maxLines: 5, dwell: 3 });
  assert.equal(tb.autoClose, true);
  assert.equal(rop2TextBoxTick(tb).close, false, 'op41 types the whole page at once (@0x3d1bc) — dwell 3 → 2');
  assert.equal(rop2TextBoxKey(tb), 'ignored', 'the OK is dropped while +0x78 > 0');
  assert.equal(rop2TextBoxTick(tb).close, false, 'dwell 2 → 1');
  assert.equal(rop2TextBoxTick(tb).close, true, 'dwell 1 → 0 closes via initTextBox (@0x3deac)');
  const keyBox = rop2OpenTextBox({ raw: '가', op: 37, mode: 2, width: 200, maxLines: 5, dwell: 1 });
  assert.equal(keyBox.autoClose, false, 'dwell byte 1 = an OK box (+0x74 = 1, +0x78 = 0)');
});

test('page walk: a trailing escape-only span is a page of its own (the guest advances +0x80 until +0x84)', () => {
  assert.equal(rop2TextBoxPageCount('가;나;다;&', 220, 3), 2);
  assert.equal(rop2TextBoxPageCount('가;나;다;', 220, 3), 1);
});

test('D7/D8: face slots, the print-direction side and the +0xbe fade arm (setTextBoxWithFace @0x3e0a8)', () => {
  const vm = { faceSlots: [null, null], textDsc: 0, printPDir: { last: -1, side: -1 } };
  const put = (face, name, motion) => RoP2GameSession.prototype.setTextBoxWithFace.call(vm, face, name, motion);
  let a = put(2, 102, 5);
  assert.deepEqual([a.face, a.side, a.slide, vm.textDsc], [2, 0, 2, 2], 'empty slot A: right side, slide 2, +0xbe = 2');
  vm.textDsc = 0;
  a = put(2, 102, 7);
  assert.deepEqual([a.face, a.motion, vm.textDsc, vm.faceSlots[1]], [2, 7, 0, null], 'same face: motion only, no fade');
  a = put(3, 3, 1);
  assert.deepEqual([a.face, a.side, vm.faceSlots[1].face, vm.faceSlots[1].flag, vm.textDsc], [3, 1, 2, 1, 0], 'second face: LEFT, old face to B');
  a = put(2, 102, 5);
  assert.deepEqual([a.face, a.side, a.flag, vm.faceSlots[1].face], [2, 0, 2, 3], 'face == B: swap');
  a = put(4, 4, 1);
  assert.deepEqual([a.face, a.side, vm.faceSlots[1].face], [4, 1, 2], 'third face: opposite side of the evicted-to-B speaker');
  const pdir = (d) => RoP2GameSession.prototype.setPrintPDir.call(vm, d).side;
  assert.deepEqual([pdir(5), pdir(5), pdir(7), pdir(5)], [1, 1, 0, 1], 'op38/43 tag: left first, toggles on a speaker change (@0x394b0)');
});

test('D9: the per-frame face draw — talking/idle motion, left action +11, slide out of slot B', () => {
  const vm = { faceSlots: [null, null], textDsc: 0 };
  const frame = (o) => RoP2GameSession.prototype.faceFrame.call(vm, o);
  RoP2GameSession.prototype.setTextBoxWithFace.call(vm, 2, 102, 5);
  let d = frame({ speaking: true, frameOdd: false });
  assert.deepEqual(d.map((x) => [x.slot, x.action, x.dx, x.dy, x.overlay]), [['A', 5, 10, 6, 0]], 'first face slides in from the right under the action-0 overlay');
  frame({ speaking: true, frameOdd: false });
  d = frame({ speaking: true, frameOdd: false });
  assert.deepEqual([d[0].dx, d[0].overlay], [0, null], 'odd (talking) motion steps the slide every frame; at rest the overlay stops');
  RoP2GameSession.prototype.setTextBoxWithFace.call(vm, 3, 3, 1);
  d = frame({ speaking: true, frameOdd: false });
  assert.deepEqual(d.map((x) => [x.slot, x.face, x.action, x.dx, x.dy, x.overlay]), [
    ['A', 3, 1 + 11, -10, 6, 11], // left, sliding in with the action-11 overlay
    ['B', 2, 6 + 0, 0, 0, 0], // B: motion 5 rounded up to 6, right, the action-0 overlay
  ]);
  d = frame({ speaking: false, frameOdd: true });
  assert.equal(d[0].action, 2 + 11, 'idle: an odd motion becomes motion+1 (@0x3d0f8)');
  d = frame({ speaking: false, frameOdd: true });
  assert.equal(d[1].dx, 5, 'slot B slides outward on odd frames (@0x3d03c-0x3d048)');
});

/* ------------------------------------------------------ boot integration */

function makeBootRenderer() {
  const base = new URL('../public/assets2/', import.meta.url);
  const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', base), 'utf8'));
  const dims = new Map(manifest.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {}, roundRect() {},
    fillRect(x, y, w, h) { ops.push(['fillRect', x, y, w, h, this.fillStyle, this.globalAlpha]); },
    drawImage(image, x, y) { ops.push(['drawImage', image?.__id ?? '', x, y]); },
    fillText() {},
    // a white LCD read-back, so the 565 alpha lerps (prim565) are measurable
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4).fill(0xff) }; },
    putImageData(d, x, y) { ops.push(['putImageData', x, y, d.width, d.height, [d.data[0], d.data[1], d.data[2]]]); },
  };
  const renderer = {
    ctx,
    async loadImage(src) {
      const dim = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: dim.width, height: dim.height, px: new Uint8ClampedArray(dim.width * dim.height * 4) };
    },
  };
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(new URL(name, base), 'utf8'));
  return { renderer, fetchJson, ops };
}

test('D1: a mode-0 box paints the DSC sheet at +0xbe = 0 (60%), the chrome after it, and decays +0xbe once per EventMgr_Render frame', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { renderer, fetchJson, ops } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  assert.equal(s.wait, 'dialogue');
  // a plain op43 narration box (mode 0, no name byte) with the fade at rest
  s.dialogue = { ...s.dialogue, opcode: 43, mode: 0, nameId: null, nameLeft: false, face: null, scroll: null };
  s.textDsc = 0;
  await boot.renderRoom();
  ops.length = 0;
  const painted = boot.paintDialogue(s.dialogue.rawText);
  assert.equal(painted.flag, true);
  // EventMgr_drawDscBox's body is DM_FillRectAlphaRGB(0, y+3, W, H-y,
  // (60 - 0)%, 0x080808): a 565 read-modify-write (src/render/rop2/prim565.js,
  // tests/rop2-parity-primitives.test.js) clipped to the LCD — rows 329..399 —
  // lerping 0x080808 over the white read-back with a = 60*255/100 = 153.
  const a = Math.trunc((60 * 255) / 100); const inv = 255 - a;
  const r5 = (inv * 0xf8 + a * 8) >> 11; const g6 = (inv * 0xfc + a * 8) >> 10;
  const ink = [(r5 << 3) | (r5 >> 2), (g6 << 2) | (g6 >> 4), (r5 << 3) | (r5 >> 2)];
  const sheet = ops.find((o) => o[0] === 'putImageData' && o[1] === 0 && o[2] === 329 && o[3] === 240 && o[4] === 400 - 329);
  assert.ok(sheet, 'the 0x080808 sheet body is painted with +0xbe = 0 (from H-74+3 to the LCD bottom)');
  assert.deepEqual(sheet[5], ink, 'at (60 - 0)% alpha over the read-back');
  const skip = ops.findIndex((o) => o[0] === 'drawImage' && o[2] === 211 && o[3] === 392);
  assert.ok(skip > ops.indexOf(sheet), 'the SKIP label (child 16 at lcdW-29, lcdH-8) is drawn AFTER the sheet (@0x3c9e4 → @0x3ca88)');
  s.textDsc = 2;
  assert.equal(boot.paintDialogue(s.dialogue.rawText).dsc, 2);
  assert.equal(s.textDsc, 2, 'extra repaints outside EventMgr_Render do not consume +0xbe');
  assert.equal(boot.tickDialogueReveal(), true, 'EventMgr_Render frame 0 steps +0xbe 2 -> 1 (@0x3c9ac-0x3c9c0)');
  assert.equal(s.textDsc, 1);
  assert.equal(boot.paintDialogue(s.dialogue.rawText).dsc, 2, 'frame 0 draws the pre-decrement +0xbe = 2 across repeated repaints');
  assert.equal(boot.paintDialogue(s.dialogue.rawText).dsc, 2);
  assert.equal(boot.tickDialogueReveal(), true, 'EventMgr_Render frame 1 steps +0xbe 1 -> 0');
  assert.equal(s.textDsc, 0);
  assert.equal(boot.paintDialogue(s.dialogue.rawText).dsc, 1);
});

test('D4 wiring: a dwell box that runs out resumes the VM from the pump tick', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { renderer, fetchJson } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  assert.equal(s.wait, 'dialogue');
  let resumed = 0;
  s.advanceDialogue = () => { resumed += 1; s.wait = null; };
  s.dialogue = { ...s.dialogue, rawText: '가나', opcode: 41, mode: 2, scroll: { dwell: 2, auto: 0 } };
  boot.tickDialogueReveal(); // the box is armed on the frame it is first seen
  assert.equal(boot.completeDialogueReveal(), 'reveal', 'the OK is swallowed (dwell lock)');
  assert.equal(boot.dialogueRevealState().lastKey, 'ignored');
  boot.tickDialogueReveal(); // typed at once (op41), dwell 2 → 1
  assert.equal(resumed, 0);
  boot.tickDialogueReveal(); // dwell 1 → 0: initTextBox
  assert.equal(resumed, 1, 'tickMovie @0x3deac closes the box and the script resumes');
});

test('D10: the event OK arms — OK on a talk box types/turns it, OK off one cuts a running op10 delay (tap and key alike)', (t) => {
  // EventMgr_KeyPressed @0x3d29c: skip byte set → return (@0x3d2bc); OK on a
  // talk state tail-calls keyPressedInTextBox (@0x3d3e0/@0x3d46c); otherwise,
  // with no NtPopup, `ldr r3,[em,#4]; cmp #0; ble ret; … str r3(=0),[em,#4]`
  // (@0x3d3f8-0x3d410) zeroes the running delay. EventMgr_checkTouchPoint
  // posts the same OK (-5, @0x39b74) for a tap off the softkeys.
  if (BIN) {
    const pins = [
      [0x3d2bc, 0x1a000002, 'bne ret — keys ignored while skipping'],
      [0x3d3e0, 0xebfff062, 'bl EventMgr_isTalkState'],
      [0x3d46c, 0xeaffff61, 'b EventMgr_keyPressedInTextBox'],
      [0x3d3f8, 0xe5963004, 'ldr r3,[em,#4] — the op10 delay counter'],
      [0x3d400, 0xdaffffb1, 'ble ret — no running delay'],
      [0x3d410, 0xe5863004, 'str r3(=0),[em,#4] — the delay is cut'],
    ];
    for (const [addr, w, why] of pins) assert.equal(word(addr), w, `${addr.toString(16)}: ${why}`);
  } else {
    t.diagnostic('guest ELF not present — word pins skipped');
  }
  const app = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  // the tap arm (OK outside the softkey zones)
  assert.match(app, /\} else if \(snap\.wait === 'delay'\) \{[\s\S]{0,400}?session\.cutDelay\(\);\s*verdict = 'cut-delay';/,
    'a tap during an op10 delay cuts it (was consume-fade)');
  // the keyboard arms (the second pack-2 keydown listener)
  assert.match(app, /else if \(mapped === 'OK' && snap\.skipping !== true && snap\.wait === 'dialogue'\) \{[\s\S]{0,300}?rop2AdvanceDialogueTap\(\)/,
    'keyboard OK reaches the talk box (was dropped: verdict null)');
  assert.match(app, /else if \(mapped === 'OK' && snap\.skipping !== true && snap\.wait === 'delay'\) \{\s*rop2\.session\.cutDelay\(\);/,
    'keyboard OK cuts a running delay');
  // the dialogue close drains one-frame yields only: an op10 delay after a
  // line runs its [em+4] frames on the pump (tickMovie case 10 @0x3df9c)
  const close = app.slice(app.indexOf('function rop2AdvanceDialogueTap()'), app.indexOf('async function rop2RepaintNow()'));
  assert.ok(close.length > 0);
  assert.doesNotMatch(close, /session\.wait === 'delay'\)\s*&&\s*yieldFrames/, 'the close never burns delay frames synchronously');
  // [S01-01] EventMgr_keyPressedInTextBox @0x3d1f8 clears textbox only; synchronous yield loop removed
  assert.doesNotMatch(close, /while \(session\.wait === 'yield'/, 'the close never burns yield frames synchronously');
  assert.match(close, /requestDialogueAdvance/, 'manual dialog tap requests deferred dialogue advance');
  // the VM half: cutDelay zeroes a delay and is inert elsewhere / under skip
  const s = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
  const op = (opcode, operands) => ({ opcode, operands: Uint8Array.from(operands), offset: 0 });
  s.funcQueue = [{ id: 0, pc: 0, instructions: [op(10, [30])] }];
  s.pump();
  assert.equal(s.wait, 'delay');
  s.cutDelay();
  assert.equal(s.delayTicks, 0, '[em+4] := 0');
});

test('P2-DLG-02: op42/mode-7 boxes sit on the map show rect, not the DP rect', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async (t) => {
  // EventMgr_drawText modes 5..7: y0 = Map_getShowY + Map_getShowH - 77
  // (@0x3cd70/@0x3cd80/@0x3cd88/@0x3cd8c); right-anchored modes 3/7/8 take
  // X = (lcdW > showW ? showX + showW : lcdW) - 10 (@0x3c8dc/@0x3c8e0/@0x3cb48,
  // margin 10 @0x61264). The Map getters read the per-map Map_initVar rect
  // (Map+8/+a/+c/+e), never the DP box.
  if (BIN) {
    const pins = [
      [0x3cd70, 0xeb0080a6, 'bl Map_getShowY (modes 5-7 Y)'],
      [0x3cd80, 0xeb0080b4, 'bl Map_getShowH'],
      [0x3cd88, 0xe0866820, 'add r6,r6,r0,lsr #16 (showY+showH)'],
      [0x3cd8c, 0xe246604d, 'sub r6,r6,#0x4d (77)'],
      [0x3cbe8, 0xeb008108, 'bl Map_getShowY (mode-8 Y)'],
      [0x3cbf8, 0xeb008116, 'bl Map_getShowH (mode-8)'],
      [0x3c8dc, 0xe1d8a4bc, 'ldrh sl,[r8,#0x4c] (live lcdW)'],
      [0x3c8e0, 0xeb0081d3, 'bl Map_getShowW (right-X compare)'],
      [0x3cb48, 0xeb008127, 'bl Map_getShowX (show-rect right edge)'],
      [0x61264, 0xe3a0000a, 'mov r0,#10 (DscBox X margin)'],
    ];
    for (const [addr, w, why] of pins) assert.equal(word(addr), w, `${addr.toString(16)}: ${why}`);
  } else {
    t.diagnostic('guest ELF not present — word pins skipped');
  }
  const { renderer, fetchJson } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  assert.equal(s.wait, 'dialogue');
  // A live op42 mode-7 box (s8(op0)+5 with op0=2): right-anchored, frame on
  // the show rect. The corpus scene-102 example is op42[2,1,60].
  s.dialogue = { ...s.dialogue, opcode: 42, mode: 7, rawText: '가나다라마', scroll: { dwell: 1, auto: 1 } };
  await boot.renderRoom();
  const lcdW = renderer.ctx.canvas.width;
  const lcdH = renderer.ctx.canvas.height;
  const painted = boot.paintDialogue(s.dialogue.rawText);
  const scene = boot.pack2.scenario.byScene.get(s.mapId);
  assert.ok(scene, 'the live scene resolves');
  const dims = boot.pack2.imageDimensions.get(rop2SceneBackdropId(scene));
  assert.ok(dims, 'the live room background size is staged');
  const dp = rop2DpRect(lcdW, lcdH);
  const view = rop2MapViewRect(dims.w, dims.h, dp);
  const show = { x: view.showX, y: view.showY, w: view.showW, h: view.showH };
  const expY = show.y + show.h - 77 + 9;
  const expX = (lcdW > show.w ? show.x + show.w : lcdW) - 10;
  assert.equal(painted.origin.y, expY, `mode-7 text Y follows showY+showH-77+9 (${show.y}+${show.h}-77+9), not the DP rect (${dp.y + dp.h - 77 + 9})`);
  assert.equal(painted.origin.x, expX, 'mode-7 right X follows the show-rect right edge');
  assert.equal(painted.origin.align, 'right');
});

test('P2-DLG-03: a paused faceless flag box owes a repaint every frame (the continue marker blinks)', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async (t) => {
  // EventMgr_drawTextFrame compares the pause state with 1 (@0x3ca54-0x3ca58)
  // and calls EventMgr_drawContinue (@0x3ca80); inside, `cmp r3,#4` (@0x39e64)
  // with the lit arm for <=4 (@0x39e68) blinks five frames on / five off
  // while paused. Op43 sets mode 0 (@0x3e5e8), a flag box.
  if (BIN) {
    const pins = [
      [0x3ca58, 0xe3530001, 'cmp pause state,#1'],
      [0x3ca80, 0xebfff4e8, 'bl EventMgr_drawContinue'],
      [0x39e64, 0xe3530004, 'cmp r3,#4 (blink: lit while %10 <= 4)'],
      [0x39e68, 0xda000009, 'ble lit arm'],
      [0x3e5e8, 0xe3a01000, 'mov r1,#0 (op43 mode 0)'],
    ];
    for (const [addr, w, why] of pins) assert.equal(word(addr), w, `${addr.toString(16)}: ${why}`);
  } else {
    t.diagnostic('guest ELF not present — word pins skipped');
  }
  const { renderer, fetchJson } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  assert.equal(s.wait, 'dialogue');
  // A faceless mode-0 op43 box with a backtick pause mid-page (text ID 3 on
  // the scene-39 -> 44 route carries one): type to the pause, then the typing
  // freezes with cursor below the page length and no op39 faces to step.
  s.dialogue = { ...s.dialogue, opcode: 43, mode: 0, rawText: '가나다라마바사`아자차카타파하', face: null, nameId: null, nameLeft: false, scroll: null };
  boot.tickDialogueReveal(); // arm the box on its first-seen frame
  for (let f = 0; f < 12 && boot.dialogueRevealState().pauseState !== 1; f += 1) {
    s.gameFrameCount = (s.gameFrameCount + 1) | 0;
    boot.tickDialogueReveal();
  }
  const st = boot.dialogueRevealState();
  assert.equal(st.pauseState, 1, 'the typed range crossed the pause: PauseText(1)');
  assert.ok(st.typed < st.pageLen, 'paused mid-page: the cursor sits below the page length');
  assert.equal(s.dialogue.face, null, 'faceless: no op39 face steps to force a repaint');
  // With typing frozen and no faces, the ONLY pixel change is the 5-on/5-off
  // continue marker — yet the host must repaint every frame or it sits frozen
  // in a static room. Before the fix this returned false.
  const lit = [];
  for (let f = 0; f < 20; f += 1) {
    s.gameFrameCount = (s.gameFrameCount + 1) | 0;
    assert.equal(boot.tickDialogueReveal(), true, `paused frame ${f}: a repaint is owed for the blinking marker`);
    lit.push((s.gameFrameCount % 10) <= 4);
  }
  assert.ok(lit.includes(true) && lit.includes(false), 'the blink phase actually toggles across the hold');
});
