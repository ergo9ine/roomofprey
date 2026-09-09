/** [p6-TXT] TXT1 - production text rendering for pack 6 (회색도시 2).
 *
 *  Pins the device text path to the THEATER build (libmyst2.theater.5579f076
 *  .arm32, the build the device runs; first PT_LOAD maps VA = file offset)
 *  and to the staged face (NanumBarunGothic, read here with a minimal sfnt
 *  reader): the CalculateLine tag dispatch, the font slots, the measure
 *  parity (rounded advances + letter space), the alter-font advances for the
 *  code units the face lacks, the name tag (F03), the variant-speaker
 *  portraits (F04), the AddLog-time backlog colour, the op63 print anchor,
 *  the anchored panel rects and the glyph-by-glyph paint. Real shipped bytes
 *  come from the play loop (blocks 21000, 8037, 55107). Record:
 *  .analysis/rop6/audit/TXT1-text-render.md.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP6_FONT_SLOTS,
  ROP6_FONT_STACK,
  ROP6_FONT_FAMILY,
  ROP6_ALTER_CODE_COUNT,
  ROP6_TEXT_PALETTE,
  layoutRoP6DeviceText,
  paintRoP6DeviceText,
  parseRoP6TagRuns,
  roP6AlterAdvance,
  roP6DeviceAdvance,
  roP6DeviceCharLen,
  roP6DeviceTextString,
  roP6FontCss,
  roP6SpaceAdvance,
  parseRoP6FaceMetrics,
  roP6DeviceLines,
  planRoP6TypingFrame,
} from '../src/render/rop6/text.js';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';
import { parseRoP6ScriptFile, parseRoP6Script } from '../src/game/rop6/script.js';
import {
  createRoP6TypingFont,
  roP6KeyProcPrint,
  ROP6_TYPING_TALK_PIXEL,
  ROP6_TYPING_TALK_LINES,
  ROP6_TYPING_MONO_LINES,
  ROP6_TYPING_DEFAULT_MODE,
  ROP6_TYPING_MODE_BUDGET,
  ROP6_TYPING_MODE1_FALLBACK,
  ROP6_PRINT_INPUT_TYPE_INIT,
  ROP6_TYPING_PAUSE_FORM,
} from '../src/game/rop6/text-print.js';
import {
  stripRoP6TagBytes,
  rop6TalkNameTag,
  ROP6_NAMETAG_COLOR_SAME,
  ROP6_NAMETAG_COLOR_OTHER,
  ROP6_NAMETAG_ALIGN,
} from '../src/ui/rop6/dialogue.js';
import {
  createRoP6TxtMeasurer,
  drawRoP6Text,
  roP6MonoPlace,
  roP6PrintAlign,
  roP6PrintAnchor,
  roP6TxtFormRects,
  ROP6_TXT_ANSWER_COLOR,
} from '../src/render/rop6/txt-paint.js';
import { createRoP6Boot, createRoP6PlayLoop, ROP6_PLAY_MOTION_VERBS, ROP6_PLAY_FONT } from '../src/game/rop6/boot.js';
import { ROP6_POPUP_BODY_STYLE, ROP6_POPUP_TITLE_STYLE } from '../src/render/rop6/popup-paint.js';
import { ROP6_INVEN_DETAIL_STYLE } from '../src/render/rop6/inven-paint.js';
import { ROP6_INVEN_NAME_SIZE } from '../src/ui/rop6/inven.js';
import {
  ROP6_BANNER_MAP_STYLE, ROP6_BANNER_MISSION_STYLE, ROP6_ITEMPOP_DESC_STYLE, ROP6_ITEMPOP_NAME_STYLE, ROP6_MONO_STYLE,
} from '../src/render/rop6/talkextras-paint.js';
import { createLayoutCache } from '../src/render/text.js'; // [p6-PERF] PH-08: the dialogue layout memo

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const TBIN = new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32')));
const hexAt = (va, n) => Buffer.from(TBIN.subarray(va, va + n)).toString('hex');
const u16At = (va) => TBIN[va] | (TBIN[va + 1] << 8);
const u32At = (va) => (TBIN[va] | (TBIN[va + 1] << 8) | (TBIN[va + 2] << 16) | (TBIN[va + 3] << 24)) >>> 0;
const DATA_DELTA = 0x1000; // second PT_LOAD: va 0x9c6ba0 <- file 0x9c5ba0

/** Minimal sfnt reader: cmap (3,1)/(3,10) formats 4/12 + hmtx + hhea. */
function loadFace(file) {
  const b = fs.readFileSync(file);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const tab = {};
  for (let i = 0, n = dv.getUint16(4); i < n; i += 1) {
    const o = 12 + 16 * i;
    tab[b.toString('latin1', o, o + 4)] = dv.getUint32(o + 8);
  }
  const upem = dv.getUint16(tab.head + 18);
  const asc = dv.getInt16(tab.hhea + 4);
  const desc = dv.getInt16(tab.hhea + 6);
  const numHM = dv.getUint16(tab.hhea + 34);
  const cmap = new Map();
  for (let i = 0, n = dv.getUint16(tab.cmap + 2); i < n; i += 1) {
    const pid = dv.getUint16(tab.cmap + 4 + 8 * i);
    const eid = dv.getUint16(tab.cmap + 6 + 8 * i);
    const off = tab.cmap + dv.getUint32(tab.cmap + 8 + 8 * i);
    if (pid !== 3 || (eid !== 1 && eid !== 10)) continue;
    const fmt = dv.getUint16(off);
    if (fmt === 4) {
      const seg2 = dv.getUint16(off + 6);
      const endO = off + 14;
      const startO = endO + seg2 + 2;
      const deltaO = startO + seg2;
      const rangeO = deltaO + seg2;
      for (let s = 0; s < seg2 / 2; s += 1) {
        const end = dv.getUint16(endO + 2 * s);
        const start = dv.getUint16(startO + 2 * s);
        const delta = dv.getInt16(deltaO + 2 * s);
        const ro = dv.getUint16(rangeO + 2 * s);
        for (let c = start; c <= end && c !== 0xffff; c += 1) {
          let g = ro === 0 ? (c + delta) & 0xffff : dv.getUint16(rangeO + 2 * s + ro + 2 * (c - start));
          if (ro !== 0 && g !== 0) g = (g + delta) & 0xffff;
          if (g !== 0) cmap.set(c, g);
        }
      }
    } else if (fmt === 12) {
      for (let k = 0, ng = dv.getUint32(off + 12); k < ng; k += 1) {
        const o = off + 16 + 12 * k;
        for (let c = dv.getUint32(o); c <= dv.getUint32(o + 4); c += 1) cmap.set(c, dv.getUint32(o + 8) + (c - dv.getUint32(o)));
      }
    }
  }
  const units = (cp) => {
    const g = cmap.get(cp);
    if (!g) return null;
    return dv.getUint16(tab.hmtx + 4 * Math.min(g, numHM - 1));
  };
  return { upem, asc, desc, has: (cp) => cmap.has(cp), units };
}
const FACE = loadFace(path.join(ASSETS6, 'fonts', 'NanumBarunGothic.ttf'));
/** The face advance (unrounded px) at a slot - the offline twin of measureText. */
const faceAt = (slot) => (ch) => {
  const u = FACE.units(ch.codePointAt(0));
  return u === null ? Number.NaN : (u * ROP6_FONT_SLOTS[slot].size) / FACE.upem;
};
const deviceAdv = (slot) => (cp) => roP6DeviceAdvance(cp, slot, faceAt(slot));
const layoutAt = (bytes, slot, maxWidth, maxLines) => layoutRoP6DeviceText(bytes, {
  slot, maxWidth, maxLines, advance: deviceAdv(slot), space: roP6SpaceAdvance(slot, faceAt(slot)),
});
const enc = (s) => new TextEncoder().encode(s);

const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SURFACE = { width: 1280, height: 768 };
let bootCache = null;
async function bootOnce() {
  if (!bootCache) bootCache = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  return bootCache;
}
/** Drive a block with player verbs only (text taps, row 0, popup closes);
 *  motion/delay parks are host-complete inside tick (ROP6_PLAY_MOTION_VERBS).
 *  A FRESH boot per walk: loops share boot.gameSwitch, so a head slot set by
 *  one block (op193) would leak into the next walk's AddLog colours. */
async function linesOf(block, max, onLine) {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE });
  if (onLine && onLine.setup) onLine.setup(loop);
  loop.startBlock(block);
  const out = [];
  for (let i = 0; i < 6000 && out.length < max; i += 1) {
    const r = loop.tick();
    const w = r.waits || [];
    if (w.includes('text')) {
      const rec = { text: loop.published.print.text, speaker: loop.published.print.nameId, sv: loop.sceneView(), tp: loop.talkPortrait() };
      if (onLine && onLine.each) onLine.each(loop, rec);
      out.push(rec);
      loop.advanceText();
    } else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('itempop')) loop.closePopup();
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    else if (w.length && !w.every((k) => ROP6_PLAY_MOTION_VERBS[k] || k === 'delay')) break;
    if (r.status !== 'running' && r.status !== 'tap') break;
  }
  return { loop, lines: out };
}

/* ---------------------------------------------------------------- slots -- */

test('slots: ROP6_FONT_SLOTS are the theater CreateGraphics/GetInstance bytes and the face metrics', () => {
  // CreateGraphics @0x18f45c: slot 0 flags 0x80d000, size 0x26*k/100; slot 1 flags 0xf000, size 28*k/100.
  assert.equal(hexAt(0x18f4e2, 4), '4ff45042'); // mov.w r2,#0xd000
  assert.equal(hexAt(0x18f4ea, 4), 'c0f28002'); // movt r2,#0x80
  assert.equal(hexAt(0x18f50a, 2), '2623'); // movs r3,#0x26
  assert.equal(hexAt(0x18f532, 8), 'c8ebc8084fea8808'); // rsb r8,r8,r8,lsl#3 ; lsl.w r8,r8,#2 (= 28k)
  assert.equal(hexAt(0x18f55c, 4), '4ff47042'); // mov.w r2,#0xf000
  assert.equal(hexAt(0x18f566, 2), '0121'); // movs r1,#1 (slot index 1)
  // EFont::GetInstance @0x1e48f8 -> SetFontLetterSpace(0, 1) -> strb [font,#0xd].
  assert.equal(hexAt(0x1e4906, 4), '00210122'); // movs r1,#0 ; movs r2,#1
  assert.equal(hexAt(0x1e48f0, 2), '5c73'); // strb r4,[r3,#0xd]
  assert.deepEqual(ROP6_FONT_SLOTS.map((s) => [s.size, s.letterSpace]), [[0x26, 1], [28, 0]]);
  // Height / ascent = the FT 26.6 rule on the staged face (asc 850, desc -299 per 1000).
  const ft = (size) => {
    const px = (v) => Math.floor((v * size * 64) / FACE.upem);
    const a = Math.ceil(px(FACE.asc) / 64);
    const d = Math.floor(px(FACE.desc) / 64);
    return { height: a - d, ascent: a };
  };
  assert.deepEqual([FACE.asc, FACE.desc, FACE.upem], [850, -299, 1000]);
  for (const s of ROP6_FONT_SLOTS) assert.deepEqual({ height: s.height, ascent: s.ascent }, ft(s.size), `slot ${s.slot}`);
  // tabW [font+0x100] (flCompleteInit @0x29852c): bit 13 clear -> 4 x space glyph, set -> 0x20.
  assert.equal(hexAt(0x2986ce, 2), '2023'); // movs r3,#0x20
  assert.equal(ROP6_FONT_SLOTS[0].fixedTab, 0);
  assert.equal(ROP6_FONT_SLOTS[1].fixedTab, 32);
  assert.equal(roP6SpaceAdvance(1, faceAt(1)), 8, 'slot-1 space = 32/4, not the face 6');
  assert.equal(roP6SpaceAdvance(0, faceAt(0)), 9, 'slot-0 space = round(224*38/1000)');
  // The play font is slot 0; every canvas stack keeps a generic fallback.
  assert.equal(ROP6_PLAY_FONT.size, 38);
  assert.equal(ROP6_PLAY_FONT.family, ROP6_FONT_FAMILY);
  assert.equal(ROP6_FONT_STACK, '"RoP6NanumGothic", sans-serif');
  assert.equal(roP6FontCss(0, 0.5), '19px "RoP6NanumGothic", sans-serif');
  assert.equal(roP6FontCss(1, 1), '28px "RoP6NanumGothic", sans-serif');
});

test('slots: every paint module that read the DrawString ALIGN byte as a size now carries the device slot', () => {
  assert.deepEqual([ROP6_POPUP_BODY_STYLE.size, ROP6_POPUP_BODY_STYLE.slot], [28, 1]);
  assert.deepEqual([ROP6_POPUP_TITLE_STYLE.size, ROP6_POPUP_TITLE_STYLE.slot], [28, 1]);
  assert.deepEqual([ROP6_INVEN_DETAIL_STYLE.size, ROP6_INVEN_DETAIL_STYLE.slot], [28, 1]);
  assert.equal(ROP6_INVEN_NAME_SIZE, 28);
  assert.equal(ROP6_BANNER_MISSION_STYLE.slot, 0);
  assert.equal(ROP6_BANNER_MAP_STYLE.slot, 1);
  assert.equal(ROP6_ITEMPOP_NAME_STYLE.slot, 0);
  assert.equal(ROP6_ITEMPOP_DESC_STYLE.slot, 1);
  assert.equal(ROP6_MONO_STYLE.slot, 0);
  // The slot words in the theater OnDraws (SetNOLFontColor r1).
  assert.equal(hexAt(0x1e042e, 2), '0121'); // CommonPop::DrawCenterStr slot 1
  assert.equal(hexAt(0x1b440e, 2), '0121'); // DrawMapName slot 1
  assert.equal(hexAt(0x1afe78, 2), '0021'); // _pnlMissionName slot 0
  assert.equal(hexAt(0x1df9f2, 2), '0021'); // ItemPop name slot 0
  assert.equal(hexAt(0x1df98e, 2), '0121'); // ItemPop desc slot 1
  assert.equal(hexAt(0x1a96c4, 2), '0121'); // InvenGame::DrawItem slot 1
  assert.equal(hexAt(0x1a93c8, 2), '0121'); // _pnlItemUseTxt slot 1
  assert.equal(hexAt(0x1b1b0c, 6), '00214ff0ff32'); // PrintTalk::DrawText slot 0, white
  assert.equal(hexAt(0x1b203c, 2), '0021'); // DrawMonoFade slot 0
});

/* ------------------------------------------------------------- dispatch -- */

test('dispatch: the theater CalculateLine tbh routes each byte the way the layout models it', () => {
  assert.equal(hexAt(0x23bb34, 8), 'da1f192a6cd8dfe8'); // subs r2,r3,#7 ; cmp r2,#0x19 ; bhi ; tbh
  const bhi = 0x23bb38 + 4 + 2 * TBIN[0x23bb38];
  assert.equal(bhi, 0x23bc14, 'bytes outside 0x07..0x20 take the default char path');
  const target = (b) => 0x23bb3e + 2 * u16At(0x23bb3e + 2 * (b - 7));
  assert.equal(target(0x07), 0x23bbde, '0x07 colour push + digit');
  assert.equal(target(0x08), 0x23bb8a, '0x08 skip');
  assert.equal(target(0x09), 0x23bb72, '0x09 tab');
  assert.equal(target(0x0a), 0x23bd04, '0x0a line end');
  assert.equal(target(0x0b), 0x23bcb2, '0x0b pop');
  assert.equal(target(0x0c), 0x23bc80, '0x0c letter tag');
  assert.equal(target(0x0d), 0x23bc74, '0x0d skip 2');
  for (let b = 0x0e; b <= 0x1f; b += 1) assert.equal(target(b), 0x23bc14, `0x${b.toString(16)} default char`);
  assert.equal(target(0x20), 0x23bc5a, '0x20 space');
  // The handlers' key bytes: digit consume, skip-2, letter 'o', pop reset, UTF-8 lead classes.
  assert.equal(hexAt(0x23bc00, 8), '13f8010b01223038'); // ldrb r0,[r3],#1 ; movs r2,#1 ; subs r0,#0x30
  assert.equal(hexAt(0x23bc74, 2), 'a11c'); // adds r1,r4,#2
  assert.equal(hexAt(0x23bca0, 2), '6f2b'); // cmp r3,#0x6f
  assert.equal(hexAt(0x23bd6a, 2), 'ff22'); // movs r2,#0xff (type-7 pop resets)
  assert.equal(hexAt(0x23bc14, 4), '03f0f002'); // and r2,r3,#0xf0
  assert.equal(hexAt(0x23bc24, 4), '03f0e002'); // and r2,r3,#0xe0
  assert.equal(hexAt(0x23bc2e, 4), '03f0c002'); // and r2,r3,#0xc0
  assert.deepEqual([0x41, 0x97, 0xc3, 0xec, 0xf0].map(roP6DeviceCharLen), [1, 1, 2, 3, 4]);
  // GotoEndTag @0x23a5a8: scan to 0x08 / 0x0b.
  assert.equal(hexAt(0x23a5ae, 4), 'b2f10801'); // subs.w r1,r2,#8
  assert.equal(hexAt(0x23a5b6, 2), '0b2a'); // cmp r2,#0xb
  // Behaviour: zero-width tags, a default-path C0 is a visible char, nothing throws.
  const p = layoutAt(Uint8Array.from([0x41, 0x08, 0x42, 0x0d, 0x58, 0x43, 0x19, 0x44, 0x0c, 0x61, 0x31, 0x08, 0x45, 0x0b]), 1, 0);
  assert.equal(roP6DeviceTextString(p), 'ABC\u0019DE');
  assert.equal(p.lines[0].glyphs.find((g) => g.cp === 0x19).w, Math.round((11 * 28) / 53), '0x19 = the alter-font advance, never zero');
  assert.doesNotThrow(() => parseRoP6TagRuns(Uint8Array.from([0x01, 0x08, 0x0c, 0x0e, 0x1f])));
});

/* --------------------------------------------------------------- layout -- */

test('layout: New Game line 1 (block 21000) paints NO stray digit and runs colour 7 where the bytes say', async () => {
  const { lines } = await linesOf(21000, 1);
  const raw = enc(lines[0].text);
  assert.deepEqual([raw[0], raw[1], raw[raw.length - 1]], [0x07, 0x37, 0x0b], 'the shipped line opens 07 37 and closes 0b');
  const plan = layoutAt(raw, 0, 1120, 2);
  assert.equal(plan.lines.length, 1);
  assert.equal(roP6DeviceTextString(plan), '막 자정이다. 밤은 아직도 길다.');
  assert.notEqual(plan.lines[0].glyphs[0].cp, 0x37, 'no stray 7 before the run (RC2-02)');
  assert.ok(plan.lines[0].glyphs.every((g) => g.color === 7), 'every glyph in palette[7] #bdbbac');
  assert.equal(ROP6_TEXT_PALETTE[7], '#bdbbac');
  // Pen = sum(glyph + 1) + spaces (9 each at 38 px): 13 glyphs, 4 spaces.
  const ink = plan.lines[0].glyphs.filter((g) => !g.sp);
  const width = ink.reduce((a, g) => a + g.w + 1, 0) + 4 * 9;
  assert.equal(plan.lines[0].width, width);
  assert.equal(ink[0].w, 34, '막 = round(892*38/1000)');
});

test('layout: the theater palette @0x86039c is ROP6_TEXT_PALETTE; idx > 9 is counted, never painted as a digit', async () => {
  const pal = [];
  for (let i = 0; i < 10; i += 1) {
    const w = u32At(0x86039c + 4 * i);
    pal.push(`#${[w & 0xff, (w >>> 8) & 0xff, (w >>> 16) & 0xff].map((v) => v.toString(16).padStart(2, '0')).join('')}`);
  }
  assert.deepEqual(pal, [...ROP6_TEXT_PALETTE]);
  // Block 55107 line 0 (shipped oddball): "<07>7CCTV ... <07>2외부 잠금<0b><07>에 ...": the
  // third 0x07 swallows the 0xEC lead; the stray continuation bytes are drawn
  // as 1-byte Latin-1 code units with alter-font advances (never U+FFFD).
  const { lines } = await linesOf(55107, 1);
  const raw = enc(lines[0].text);
  const at = raw.findIndex((b, i) => b === 0x07 && raw[i + 1] === 0xec);
  assert.ok(at > 0, 'the shipped 07 EC pair');
  const plan = layoutAt(raw, 0, 1120, 2);
  assert.equal(plan.oob, 1, 'one palette read past the table (device @0x23b10c-18, refused txt-palette-oob)');
  const cps = plan.lines.flatMap((l) => l.glyphs.map((g) => g.cp));
  assert.ok(!cps.includes(0xfffd));
  assert.ok(cps.includes(0x97) && cps.includes(0x90), 'stray 0x97/0x90 are device chars');
  const g97 = plan.lines.flatMap((l) => l.glyphs).find((g) => g.cp === 0x97);
  assert.equal(g97.w, Math.round((24 * 38) / 53), 'alter-font advance at slot 0');
  assert.ok(!roP6DeviceTextString(plan).startsWith('7'));
  assert.ok(roP6DeviceTextString(plan).startsWith('CCTV'));
});

test('layout: CalculateLine wrap - spaces accumulate unchecked, the overflowing char carries, a tag carries with it', () => {
  const adv = () => 10;
  const lay = (s, maxWidth, slot = 1) => layoutRoP6DeviceText(enc(s), { slot, maxWidth, advance: adv, space: 8 });
  // Exact fit continues (maxW < acc+sb is false at equality).
  assert.equal(lay('AAA', 30).lines.length, 1);
  // "AA B": acc 20, sb 8, B -> 30+8 > 30 -> B carries; the trailing space stays on line 1.
  const w1 = lay('AA B', 30);
  assert.deepEqual(w1.lines.map((l) => roP6DeviceTextString({ lines: [l] })), ['AA ', 'B']);
  // A colour tag right before the overflowing char carries WITH it (r5 = the 0x07 @0x23bbfe).
  const w2 = lay('AA \u00072B\u000b', 30);
  assert.equal(enc('AA \u00072B\u000b')[w2.lines[1].start], 0x07, 'line 2 re-parses the tag');
  assert.deepEqual(w2.lines[1].glyphs.map((g) => [g.cp, g.color]), [[0x42, 2]]);
  // A coloured run wraps: line 2 keeps the colour, the close on line 2 resets it (persistent draw stack).
  const w3 = lay('\u00072AAAAAA\u000bBB', 40);
  assert.deepEqual(w3.lines.map((l) => l.glyphs.map((g) => g.color)), [[2, 2, 2, 2], [2, 2, null, null]]);
  // 0x0a ends a line (consumed); slot 0 adds the letter space to every glyph.
  const w4 = layoutRoP6DeviceText(enc('AB\nC'), { slot: 0, maxWidth: 0, advance: adv, space: 9 });
  assert.deepEqual(w4.lines.map((l) => [roP6DeviceTextString({ lines: [l] }), l.width]), [['AB', 22], ['C', 11]]);
  // A page holds maxLines; pages counts the rest (SetTyping 2 lines @0x1b4f16).
  const w5 = layoutRoP6DeviceText(enc('A\nB\nC'), { slot: 0, maxLines: 2, advance: adv });
  assert.deepEqual([w5.lines.length, w5.pages, w5.totalLines], [2, 2, 3]);
  // The progress guard: a glyph wider than the box still advances (named).
  const w6 = layoutRoP6DeviceText(enc('AB'), { slot: 1, maxWidth: 5, advance: adv });
  assert.equal(w6.lines.length, 2);
  assert.ok(w6.guards.every((g) => g.startsWith('txt-calcline-progress')));
});

test('measure: advances round the FreeType 26.6 value (the precache proves round), letter space only on slot 0', () => {
  assert.equal(deviceAdv(0)(0xac00), 34); // 892*38/1000 = 33.896
  assert.equal(deviceAdv(1)(0xac00), 25); // 892*28/1000 = 24.976
  assert.equal(deviceAdv(0)(0x37), 22); // 583*38/1000 = 22.154
  assert.equal(deviceAdv(0)(0x41), 24); // 644*38/1000 = 24.472
  const p0 = layoutRoP6DeviceText(enc('가가'), { slot: 0, advance: deviceAdv(0) });
  const p1 = layoutRoP6DeviceText(enc('가가'), { slot: 1, advance: deviceAdv(1) });
  assert.deepEqual([p0.lines[0].glyphs[1].x, p1.lines[0].glyphs[1].x], [35, 25]);
});

test('alter font: the table is exactly the 128 code units in 0x01..0xFF the staged face lacks (none skipped, none zero by fiat)', () => {
  assert.equal(ROP6_ALTER_CODE_COUNT, 128);
  const absent = [];
  for (let cp = 1; cp <= 0xff; cp += 1) if (!FACE.has(cp)) absent.push(cp);
  assert.equal(absent.length, 128);
  for (const cp of absent) assert.notEqual(roP6AlterAdvance(cp, 0), null, `0x${cp.toString(16)} has an alter advance`);
  for (let cp = 1; cp <= 0xff; cp += 1) if (FACE.has(cp)) assert.equal(roP6AlterAdvance(cp, 0), null, `0x${cp.toString(16)} uses the face`);
  // C0 controls are 11 px at 53 (0x02 alone is 0), stray C1/continuations 24.
  assert.equal(roP6AlterAdvance(0x19, 0), 8);
  assert.equal(roP6AlterAdvance(0x02, 0), 0);
  assert.equal(roP6AlterAdvance(0x90, 1), Math.round((24 * 28) / 53));
});

test('strip: the display text drops the colour digit with the tag (RC2-02) on every shipped shape', () => {
  assert.equal(stripRoP6TagBytes('\u00077막 자정이다. 밤은 아직도 길다.\u000b'), '막 자정이다. 밤은 아직도 길다.');
  assert.equal(stripRoP6TagBytes('아까.... \u00072창문\u000b에서 본...?'), '아까.... 창문에서 본...?');
  assert.equal(stripRoP6TagBytes('\u00077흐릿한 눈앞에 \u000b\u00072두 개의 얼굴\u000b'), '흐릿한 눈앞에 두 개의 얼굴');
});

/* ------------------------------------------------------------- name tag -- */

test('name tag (F03): the theater DrawNameTag rule bytes and the helper on the real tables', async () => {
  assert.equal(hexAt(0x1b251a, 2), '511c'); // adds r1,r2,#1 (-1 -> no tag)
  assert.equal(hexAt(0x1b252e, 4), 'b3f93013'); // ldrsh.w r1,[r3,#0x330]
  assert.equal(hexAt(0x1b253a, 16), '47f6a2724bf6c003cff66272cff69473'); // 0xff627fa2 / 0xff94b8c0
  assert.equal(hexAt(0x1b2538, 2), '0021'); // SetNOLFontColor slot 0
  assert.equal(hexAt(0x1b2564, 2), '632a'); // cmp r2,#0x63
  assert.equal(hexAt(0x1b2584, 4), '03fb1123'); // mls (speaker % 100)
  assert.equal(hexAt(0x1b25b2, 4), 'd3f82c11'); // ldr.w r1,[r3,#0x12c] (SET_07 row 75)
  assert.equal(hexAt(0x1b2594, 2), '1123'); // movs r3,#0x11 (align: left, v-centre)
  assert.equal(ROP6_NAMETAG_ALIGN, 0x11);
  // The lead word is GameSwitch+0x330: literal 0xffffcb2c on GOT base 0x840640+pc.
  assert.equal(u32At(0x1b25bc), 0x840640);
  assert.equal(u32At(0x1b25c0), 0xffffcb2c);
  const slot = (0x840640 + 0x1b2520 - 0x34d4) >>> 0;
  assert.equal(slot, 0x9ef68c);
  assert.equal(u32At(slot - DATA_DELTA), 0xa06840, 'GOT -> Singleton<GameSwitch>::_pInstance');
  const b = await bootOnce();
  const s07 = rop6TalkNameTag(b.tables, 105, -1);
  assert.equal(s07.text, '? ? ?');
  assert.equal(s07.color, ROP6_NAMETAG_COLOR_OTHER);
  assert.equal(rop6TalkNameTag(b.tables, 105, 5).color, ROP6_NAMETAG_COLOR_SAME, '105 is the same character as 5');
  assert.deepEqual(rop6TalkNameTag(b.tables, -1, 0), { text: null, color: null });
  const zero = rop6TalkNameTag(b.tables, 0, 0);
  assert.equal(zero.text, '정은창');
  assert.equal(zero.color, ROP6_NAMETAG_COLOR_SAME);
  assert.equal(rop6TalkNameTag(b.tables, 0, -1).color, ROP6_NAMETAG_COLOR_OTHER, 'lead -1 never matches');
  assert.match(String(rop6TalkNameTag(b.tables, 99, -1).refusal), /rop6-nametag-row-99/, 'past SET_13 refuses by name');
});

test('variant speakers (F04) + the sceneView name tag on block 8037', async () => {
  const { parseRoP6CostumeCatalog } = await import('../src/render/rop6/costume.js');
  const info = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'costume.png', '0.bin')));
  const records = [];
  for (let k = 0; k < 28; k += 1) records.push(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'costume.png', `1_${k}.bin`))));
  const cat = parseRoP6CostumeCatalog({ info, records });
  const { lines } = await linesOf(8037, 20, { setup: (loop) => loop.setCostumeCatalog(cat) });
  const v = lines.filter((l) => l.speaker === 105);
  assert.ok(v.length >= 5, `speaker-105 lines (${v.length})`);
  assert.ok(v.every((l) => l.sv.nameTag.text === '? ? ?'), 'the hidden identity reads ? ? ?');
  assert.equal(v[0].tp.portrait, null, 'before PLACE(char 5) nobody is drawn');
  assert.match(String(v[0].tp.refusal), /variant-unplaced-105/);
  const placed = v.filter((l) => l.tp.portrait);
  assert.ok(placed.length >= 3 && placed.every((l) => l.tp.portrait.charId === 5), 'after the placement 105 shows char 5');
  const zero = lines.find((l) => l.speaker === 0);
  assert.equal(zero.sv.nameTag.text, '정은창');
  assert.equal(zero.tp.portrait.charId, 0);
  const narr = lines.find((l) => l.speaker === -1);
  assert.equal(narr.sv.nameTag.text, null);
  // sceneView hands the painter the RAW bytes (the tags reach the dispatch).
  assert.equal(narr.sv.texts[0].kind, 'talk');
  assert.equal(narr.sv.texts[0].slot, 0);
  assert.equal(narr.sv.texts[0].maxLines, 2);
  assert.equal(narr.sv.texts[0].bytes[0], 0x07, 'raw 0x07 kept for the dispatch');
});

test('backlog: rows carry the AddLog-time name colour (PrintTextStart reads GameSwitch+0x330 = headSlot)', async () => {
  assert.equal(hexAt(0x1b4e98, 4), 'b3f93023'); // ldrsh.w r2,[r3,#0x330]
  assert.equal(u32At(0x1b4f74), 0xffffcb2c, 'the same GOT slot as DrawNameTag');
  const { loop } = await linesOf(8037, 4, { each: (lp, rec) => { if (rec.speaker === 0) lp.gameSwitch().headSlot = 0; } });
  const rows = loop.backlogLines();
  const first0 = rows.findIndex((r) => r.speaker === 0);
  assert.ok(first0 >= 0);
  assert.equal(rows[first0].color >>> 0, ROP6_NAMETAG_COLOR_OTHER, 'logged while the head was -1');
  for (const r of rows.slice(first0 + 1)) {
    if (r.speaker === 0) assert.equal(r.color >>> 0, ROP6_NAMETAG_COLOR_SAME, 'logged after the head became 0');
    if (r.speaker === -1) assert.equal(r.color >>> 0, ROP6_NAMETAG_COLOR_OTHER, '-1 never matches');
  }
});

/* --------------------------------------------------------- the surfaces -- */

test('print anchor: op63 types through ConvertAlignTypeForEvt + CalcPrintTxtPos', () => {
  assert.equal(hexAt(0x1b19a6, 4), '12f4e07f'); // tst.w r2,#0x1c0
  assert.equal(hexAt(0x1b19ba, 4), '11f4927f'); // tst.w r1,#0x124
  assert.equal(hexAt(0x1b1a1a, 2), '323b'); // subs r3,#0x32 (h - 50)
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(roP6PrintAlign), [9, 0x11, 0x21, 0x0c, 0x14, 0x24, 0x0a, 0x12, 0x22, 0]);
  const panel = { x: 50, y: 601, w: 1120, h: 117 };
  assert.deepEqual(roP6PrintAnchor(roP6PrintAlign(0), panel), { x: 50, y: 601 });
  assert.deepEqual(roP6PrintAnchor(roP6PrintAlign(7), panel), { x: 50 + 560, y: 601 + 58 });
  assert.deepEqual(roP6PrintAnchor(roP6PrintAlign(5), panel), { x: 50 + 1120, y: 601 + 117 - 50 });
});

test('panels: the anchored runtime rects of the text controls from the staged gameui forms', () => {
  const dir = path.join(ASSETS6, 'blobs', 'gameui.png');
  const info = new Uint8Array(fs.readFileSync(path.join(dir, '0.bin')));
  const rects = (formId) => roP6TxtFormRects(new Uint8Array(fs.readFileSync(path.join(dir, `1_${formId - 1}.bin`))), info, formId);
  const f2 = rects(2);
  assert.deepEqual(f2.get('_pnlText'), { x: 50, y: 601, w: 1120, h: 117 }, 'the talk text panel sits at the BOTTOM at runtime');
  assert.deepEqual(f2.get('_pnlNameTag'), { x: 35, y: 528, w: 146, h: 45 });
  const f4 = rects(4);
  assert.deepEqual(f4.get('_pnlAns0'), { x: 40, y: 188, w: 1200, h: 60 });
  assert.equal(f4.get('_pnlAns0').x + (f4.get('_pnlAns0').w >> 1), 640, 'answers centre on x 640 (DrawSelectAns w>>1)');
  assert.deepEqual(rects(5).get('_pnlAns2'), { x: 40, y: 355, w: 1200, h: 60 });
  assert.deepEqual(rects(3).get('_pnlText'), { x: 235, y: 283, w: 800, h: 200 });
  assert.deepEqual(rects(16).get('_pnlText'), { x: 0, y: 0, w: 1280, h: 768 });
  assert.equal(hexAt(0x1b3ca0, 2), '1224'); // DrawSelectAns movs r4,#0x12
  assert.equal(hexAt(0x1b3c70, 4), '4ef2e312'); // movw r2,#0xe1e3 (0xffd5e1e3 leg)
  assert.equal(ROP6_TXT_ANSWER_COLOR, 0xffd5e1e3);
});

test('mono: the narration anchor is SetMono/DrawMonoFade (viewbox centre, block centred on HH)', () => {
  assert.equal(hexAt(0x1b4bce, 4), 'a0eb6707'); // sub.w r7,r0,r7,asr #1
  assert.equal(hexAt(0x1b2030, 4), '4ff00a0b'); // mov.w fp,#0xa (align)
  assert.deepEqual(roP6MonoPlace(1), { x: 640, y: 384 - 22, w: 1280, align: 0x0a, slot: 0, fill: 0xffffffff });
  assert.equal(roP6MonoPlace(2).y, 384 - 45);
});

test('paint: one fillText per inked glyph at the device pen, design units through the scale, fallback stack, nothing skipped', () => {
  const calls = [];
  const ctx = {
    font: '', fillStyle: '', textAlign: '', textBaseline: '', globalAlpha: 1,
    save() {}, restore() {},
    measureText(ch) { // the staged face's per-mille advances at the current px size (가 892, space 224)
      const px = parseFloat(this.font);
      return { width: (ch === ' ' ? 0.224 : 0.892) * px };
    },
    fillText(s, x, y) { calls.push({ s, x, y, font: this.font, fill: this.fillStyle }); },
  };
  const m = createRoP6TxtMeasurer(ctx);
  // A coloured run, an absent code point (U+2026, drawn by the fallback
  // family exactly like the device's alter font), a default-path C0 byte.
  const r = drawRoP6Text(ctx, m, { bytes: enc('\u00072가\u000b …\u0019'), slot: 0, x: 100, y: 50, w: 0, align: 0, fill: 0xffffffff, sx: 0.5, sy: 0.5 });
  assert.equal(r.glyphs, 3);
  assert.deepEqual(calls.map((c) => c.s), ['가', '…', '\u0019'], 'every non-space glyph is drawn, none skipped');
  assert.ok(calls.every((c) => c.font === '19px "RoP6NanumGothic", sans-serif'));
  assert.equal(calls[0].fill, ROP6_TEXT_PALETTE[2]);
  assert.equal(calls[1].fill, 'rgba(255,255,255,1)');
  // Pen: 가 at 0; space after 34+1 -> 35; U+2026 at 35+9 = 44; 0x19 at 44+34+1 = 79 (alter: 8 px).
  assert.deepEqual(calls.map((c) => c.x), [50, (100 + 44) * 0.5, (100 + 79) * 0.5]);
  assert.ok(calls.every((c) => c.y === (50 + 33) * 0.5), 'baseline = top + ascent 33');
  assert.deepEqual(r.box, { x: 100, y: 50, w: 79 + 8, h: 45 });
  // Right/centre alignment reads the device align byte.
  calls.length = 0;
  const c = drawRoP6Text(ctx, m, { text: '가', slot: 1, x: 640, y: 300, w: 0, align: 0x12, fill: 0xff000000, sx: 1, sy: 1 });
  assert.equal(calls[0].x, 640 - (25 >> 1));
  assert.equal(calls[0].y, 300 - (33 >> 1) + 24);
  assert.equal(c.text, '가');
  // paintRoP6DeviceText alone: alpha maps 0..100.
  const seen = [];
  paintRoP6DeviceText({ ...ctx, set globalAlpha(v) { seen.push(v); }, get globalAlpha() { return 1; } }, layoutRoP6DeviceText(enc('A'), { slot: 1, advance: () => 10 }), { slot: 1, x: 0, y: 0, alpha: 40 });
  assert.deepEqual(seen, [0.4]);
});

test('face metrics: the in-page hmtx reader equals an independent sfnt read; the measurer asks the face before the canvas', () => {
  const m = parseRoP6FaceMetrics(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'fonts', 'NanumBarunGothic.ttf'))));
  assert.deepEqual([m.upem, m.asc, m.desc], [FACE.upem, FACE.asc, FACE.desc]);
  let diff = 0;
  for (let cp = 0x01; cp <= 0xd7a3; cp += 1) if (m.units(cp) !== FACE.units(cp)) diff += 1;
  assert.equal(diff, 0, 'every advance agrees with the independent reader');
  const calls = [];
  const ctx = { font: '', save() {}, restore() {}, measureText(ch) { calls.push(ch); return { width: 99 }; } };
  const mm = createRoP6TxtMeasurer(ctx, m);
  assert.equal(mm.advance(0)(0xac00), 34);
  assert.equal(mm.advance(1)(0xac00), 25);
  assert.equal(mm.advance(0)(0x19), 8, 'a C0 default-path byte takes the alter advance');
  assert.deepEqual(calls, [], 'the face answered; no canvas measure');
  assert.equal(mm.advance(0)(0x2026), 99, 'U+2026 (absent from the face and the alter table) measures through the fallback');
  assert.deepEqual(calls, ['…']);
  assert.deepEqual([mm.space(0), mm.space(1)], [9, 8]);
  assert.equal(mm.hasFace(), true);
});

// [p6-PERF] PH-08: the per-frame dialogue layout memo (src/render/text.js).
test('perf: createLayoutCache memos by key, evicts oldest-first, clears', () => {
  assert.throws(() => createLayoutCache(0), RangeError);
  const c = createLayoutCache(2);
  assert.equal(c.get('a'), undefined);
  assert.equal(c.size, 0);
  c.set('a', { v: 1 });
  c.set('b', { v: 2 });
  assert.equal(c.get('a').v, 1);
  assert.equal(c.size, 2);
  c.set('c', { v: 3 }); // full: evicts the oldest ('a'); get() does not refresh recency
  assert.equal(c.get('a'), undefined);
  assert.equal(c.get('b').v, 2);
  assert.equal(c.size, 2);
  c.set('b', { v: 20 }); // re-set refreshes recency: order is now c,b
  c.set('d', { v: 4 }); // evicts 'c'
  assert.equal(c.get('c'), undefined);
  assert.equal(c.get('b').v, 20);
  assert.equal(c.get('d').v, 4);
  c.clear();
  assert.equal(c.size, 0);
  assert.equal(c.get('b'), undefined);
});

// [p6-PERF] PH-08: the cached layout+paint split (src/app.js rop6TxtDraw)
// paints and returns EXACTLY what the uncached drawRoP6Text does — the paint
// still runs every tick, so the per-frame canvas is unchanged.
test('perf: the cached layout+paint split equals drawRoP6Text (record + glyph calls)', () => {
  const calls = [];
  const ctx = {
    font: '', fillStyle: '', textAlign: '', textBaseline: '', globalAlpha: 1,
    save() {}, restore() {},
    measureText(ch) {
      const px = parseFloat(this.font);
      return { width: (ch === ' ' ? 0.224 : 0.892) * px };
    },
    fillText(s, x, y) { calls.push({ s, x, y, font: this.font, fill: this.fillStyle }); },
  };
  const m = createRoP6TxtMeasurer(ctx);
  const cache = createLayoutCache(16);
  // The app.js glue, mirrored (key: slot/width/lines/face-rev/content):
  const splitDraw = (d, rev) => {
    const dd = { sx: 1, sy: 1, ...d };
    const slot = dd.slot === 1 ? 1 : 0;
    const raw = dd.bytes instanceof Uint8Array ? dd.bytes : null;
    const content = raw ? Buffer.from(raw).toString('hex') : String(dd.text ?? '');
    const key = `${slot}:${dd.w || 0}:${dd.maxLines ?? ''}:${rev}:${content}`;
    let hit = cache.get(key);
    if (!hit) {
      const bytes = raw || new TextEncoder().encode(String(dd.text ?? ''));
      const plan = layoutRoP6DeviceText(bytes, {
        slot, maxWidth: dd.w || 0, maxLines: dd.maxLines,
        advance: m.advance(slot), space: m.space(slot),
      });
      hit = cache.set(key, {
        plan,
        text: roP6DeviceTextString(plan),
        colors: plan.lines.flatMap((ln) => ln.glyphs.map((g) => (g.color === null ? -1 : g.color))),
      });
    }
    const pr = paintRoP6DeviceText(ctx, hit.plan, {
      slot, x: dd.x, y: dd.y, align: dd.align, fill: dd.fill, alpha: dd.alpha, sx: dd.sx, sy: dd.sy,
    });
    return {
      glyphs: pr.glyphs, lines: pr.lines, box: pr.box,
      pages: hit.plan.pages, oob: hit.plan.oob, text: hit.text, colors: hit.colors,
    };
  };
  const matrix = [
    { bytes: enc('7막 자정이다. 밤은 아직도 길다.'), slot: 0, x: 100, y: 50, w: 640, align: 0x12, fill: 0xffffffff, maxLines: 2, sx: 0.5, sy: 0.5 },
    { bytes: enc('7막 자정이다. 밤은 아직도 길다.'), slot: 1, x: 100, y: 50, w: 640, align: 0x12, fill: 0xffffffff, maxLines: 2, sx: 0.5, sy: 0.5 },
    { text: '이름표', slot: 0, x: 200, y: 300, w: 300, align: 0x11, fill: 0xffd5e1e3, sx: 1, sy: 1 },
    { bytes: enc('\u00072가\u000b …\u0019'), slot: 0, x: 100, y: 50, w: 0, align: 0, fill: 0xffffffff, sx: 0.5, sy: 0.5 },
    { text: '선택지 답', slot: 0, x: 640, y: 400, w: 500, align: 0x12, fill: ROP6_TXT_ANSWER_COLOR, alpha: 80, maxLines: 1, sx: 1, sy: 1 },
  ];
  for (const d of matrix) {
    calls.length = 0;
    const ref = drawRoP6Text(ctx, m, d);
    const refCalls = calls.slice();
    assert.ok(refCalls.length > 0, 'the reference paints glyphs');
    calls.length = 0;
    const miss = splitDraw(d, 0);
    const missCalls = calls.slice();
    calls.length = 0;
    const hit = splitDraw(d, 0);
    const hitCalls = calls.slice();
    assert.deepEqual(miss, ref, 'layout-miss split equals the uncached record');
    assert.deepEqual(hit, ref, 'layout-hit split equals the uncached record');
    assert.deepEqual(missCalls, refCalls, 'layout-miss paints the identical glyph calls');
    assert.deepEqual(hitCalls, refCalls, 'layout-hit paints the identical glyph calls');
    // A face revision re-lays-out (no stale plan) and still equals reference.
    calls.length = 0;
    assert.deepEqual(splitDraw(d, 1), ref, 'post-face-change split equals the uncached record');
  }
  assert.ok(cache.size <= 16, 'the memo stays bounded');
});

/* ------------------------------------------------- typing (P6-C50) ------ */
/* EFont::DrawTypingString @0x1e5114 + PrintTalk::KeyProcPrint @0x1b1c28.  */
/* The census runs over every shipped op64 site in the script container.   */

let corpusCache = null;
function corpusChunks() {
  if (!corpusCache) {
    const blob = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'script000.png', 'container.bin')));
    const dec = parseRoP6ScriptFile(blob, { decompress: (p) => decompressLzmaAlone(p) });
    corpusCache = dec.chunks.filter((c) => c.index !== 0 && c.stream).map((c) => ({
      index: c.index, s: c.stream, bank: c.hdrA - 8,
      blocks: parseRoP6Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index }).blocks,
    }));
  }
  return corpusCache;
}
function* op64Sites() {
  for (const c of corpusChunks()) for (const b of c.blocks) {
    let nth = 0;
    for (const cmd of b.commands) {
      if (cmd.op !== 64) continue;
      nth += 1;
      const a = cmd.at;
      const off = (c.s[a + 12] | (c.s[a + 13] << 8) | (c.s[a + 14] << 16) | (c.s[a + 15] << 24)) | 0;
      let e = c.bank + off;
      const st = e;
      while (e < c.s.length && c.s[e] !== 0) e += 1;
      yield { block: b.id, nth, chunk: c.index, raw: c.s.slice(st, e) };
    }
  }
}
const op64Bytes = (block, nth) => { for (const s of op64Sites()) if (s.block === block && s.nth === nth) return s.raw; return null; };
const talkFontOf = (raw) => {
  const full = layoutAt(raw, 0, 1120); // NO maxLines
  const f = createRoP6TypingFont();
  f.setTyping({ widths: roP6DeviceLines(raw, full).map((l) => l.width), linesPerPage: 2, pixel: 10, width: 1120 });
  return { full, f, plan: (fr) => planRoP6TypingFrame(raw, full, fr, { slot: 0 }) };
};

test('typing (P6-C50): the theater EFont typing bytes', () => {
  const B = (va, n, hex) => assert.equal(hexAt(va, n), hex, `@0x${va.toString(16)}`);
  B(0x1e4ab4, 8, '416201b970470162'); // SetTypingPixel
  B(0x1e4ac4, 2, '8162'); // [0x28] width
  B(0x1e4ac8, 2, '4272'); // strb [9] lines-per-page
  B(0x1e4ad6, 2, '2561'); // [0x10] pageBase
  B(0x1e4adc, 2, '6561'); // [0x14] curLine
  B(0x1e4ae2, 2, 'e360'); // [0xc] total
  B(0x1e4ad2, 4, '73699847'); // ldr r3,[r6,#0x14]; blx r3 = GetLineCount
  B(0x1e4aec, 2, '0a23'); // 10 started bytes
  B(0x1e4afa, 4, '84f83a30'); // strb [0x3a] = 0
  B(0x1b4f16, 2, '0222'); // PrintTextStart lines 2
  B(0x1b4f1a, 4, '0a200090'); // pixel 10
  B(0x1b4f20, 4, '2ff0eefd'); // bl SetTyping
  B(0x1b4e80, 4, '01232b74'); // active = 1
  B(0x1b4f5e, 2, '0121'); // movs r1,#1
  B(0x1b4f66, 4, '30f0bfba'); // bl SetInputTypingSkip
  B(0x23a87a, 2, '0121'); // TagVarInit mode 1
  B(0x23a88a, 2, 'd965'); // [ts+0x5c] = 1
  B(0x23a884, 4, '83f85120'); // hold 0
  B(0x23b100, 4, '7329f8d0'); // 's' close cmp
  B(0x23b0f6, 4, '0121e165'); // restore 1
  B(0x1e5132, 8, 'b742b4bf3a463246'); // min(lpp, rem)
  B(0x1e513c, 4, '02fb05f2'); // mul by pitch
  B(0x1e5148, 2, '656a'); // ldr r5,[r4,#0x24]
  B(0x1e514c, 6, '002d00f00981'); // budget 0 -> full path
  B(0x1e516c, 10, 'e31893f83060002e72d0'); // page started?
  B(0x1e5266, 12, '2369e6610122e31883f83020'); // [0x1c]=0, started
  B(0x1e527c, 16, '94f909300021226984f83a10d2186261'); // complete path
  B(0x1e5196, 18, '6369e31893f830201ab9e261012283f83020'); // loop-top reset
  B(0x1e51c2, 12, '226963699119994283466cd0'); // typing line?
  B(0x1e52a8, 8, 'e169a06981428eda'); // revealed < width
  B(0x1e52b0, 4, '98f85130'); // hold read
  B(0x1e52b6, 12, 'd8f85c30012b4cd0022b47d0'); // mode switch
  B(0x1e52e0, 4, '03236362'); // mode 0 -> 3
  B(0x1e5352, 4, '1e226262'); // mode 2 -> 30
  B(0x1e5358, 10, '236a002b08bf0a236362'); // mode 1 -> [0x20] or 10
  B(0x1e52c4, 6, '94f83b3013b9'); // pause
  B(0x1e52ca, 6, '636ac918e161'); // reveal += budget
  B(0x1e52da, 2, '0691'); // box.w = revealed
  B(0x1e51f0, 2, '2022'); // flags 0x20
  B(0x1e528e, 12, 'a369002bcedde269934230dd'); // <= 0 stall / line done
  B(0x1e530e, 12, '61697b441b68626801316161'); // curLine++
  B(0x1e50fa, 2, '38b1'); // SetTypingValue NULL skip
  B(0x1e5106, 2, '536c'); // ldr r3,[r2,#0x44]
  B(0x1e510a, 2, 'a861'); // str r0,[r5,#0x18]
  B(0x1e51b2, 2, '5b6b'); // vt+0x34 x anchor
  B(0x1e54bc, 42, '4369c26893420cda90f9091002698a18934208dac26983699a42b4bf0020012070470120704701207047'); // IsPrintTextTypingEnd
  B(0x1e54e8, 18, 'c36880f83a105a1e22f00102436102617047'); // SetInputTypingSkip
  B(0x1e54fc, 20, '90f909100269c36888188342d4bf002001207047'); // IsNextPageExist
  B(0x1e5520, 6, '012084f83a00'); // NextPageTyping: complete
  B(0x1e553c, 12, '2269012094f90930d3182361'); // NextPageTyping: page step
  B(0x1b1c38, 20, '237ce07c0bb1012805d078b9b4f91630002b00dd'); // KeyProcPrint gate
  B(0x1b1c50, 2, '0121'); // NextPageTyping(1)
  B(0x1b1c5c, 8, '38b90120607410bd'); // ack
  B(0x1b1986, 6, '01224374c274'); // Init type 1
  B(0x1b1d74, 4, '467c3eb9'); // ProcPrint reads [0x11]
  B(0x1b1ad0, 4, '5b7963bb'); // DrawText skip early-out
  B(0x1b1af6, 2, '1d29'); // form 29
  B(0x1b1b08, 4, '80f83b30'); // [0x3b] store
  B(0x1b1b28, 4, '33f02cfc'); // bl DrawTypingString
  B(0x1b5686, 2, '0021'); // ShowSelect pixel 0
  B(0x1b568c, 4, '2ff012fa'); // bl SetTypingPixel
  B(0x23a42c, 2, '0c99'); // GetCurLineTo(box.w)
  B(0x23a430, 2, 'db6a'); // ldr r3,[r3,#0x2c]
  B(0x23c03e, 12, '9f1b002fc2eb0303636125dd'); // zero progress -> NULL
  B(0x23bd22, 8, '04eb09039a4542d3'); // overflow compare
  B(0x23bdb0, 4, '0a950022'); // back to carry
  B(0x23bbb0, 2, '2278'); // ldrb r2,[r4]
  B(0x23bbc4, 2, 'a2d1'); // bne
  B(0x2777d8, 4, '94f90d20'); // letter space per glyph in the width measure
  // Vtable words (data segment: file = VA - DATA_DELTA).
  assert.equal(u32At(0x9e6388 + 0x14 - DATA_DELTA), 0x23bea9); // GetLineCount @0x23bea8
  assert.equal(u32At(0x9e6388 + 0x24 - DATA_DELTA), 0x23c0b5); // GetCurLine
  assert.equal(u32At(0x9e6388 + 0x2c - DATA_DELTA), 0x23bff5); // GetCurLineTo
  assert.equal(u32At(0x9e6388 + 0x38 - DATA_DELTA), 0x23a379); // DrawString
  assert.equal(u32At(0x9e6338 + 0x34 - DATA_DELTA), 0x29e711);
  assert.equal(u32At(0x9e6338 + 0x44 - DATA_DELTA), 0x23a5e9); // cflTagLineString::flTextWidth(gfx)
  // Constants.
  assert.equal(ROP6_TYPING_TALK_PIXEL, 10);
  assert.equal(ROP6_TYPING_TALK_LINES, 2);
  assert.equal(ROP6_TYPING_MONO_LINES, 8);
  assert.equal(ROP6_TYPING_DEFAULT_MODE, 1);
  assert.deepEqual(ROP6_TYPING_MODE_BUDGET, { 0: 3, 2: 30 });
  assert.equal(ROP6_TYPING_MODE1_FALLBACK, 10);
  assert.equal(ROP6_PRINT_INPUT_TYPE_INIT, 1);
  assert.equal(ROP6_TYPING_PAUSE_FORM, 29);
});

test('typing (P6-C50): block 2009 line 1 "후..." reveals 10 px per draw, glyph by glyph, and ends on draw 8', () => {
  const raw = op64Bytes(2009, 1);
  assert.equal(Buffer.from(raw).toString('hex'), 'ed9b842e2e2e');
  const { full, f, plan } = talkFontOf(raw);
  assert.deepEqual(roP6DeviceLines(raw, full).map((l) => l.width), [71]);
  assert.equal(f.isTypingEnd(), true, 'stale [0x18] = [0x1c] = 0 reports ended before the first draw');
  const ink = [0, 0, 0, 1, 2, 3, 3, 4];
  const rets = [0, 0, 0, 0, 0, 0, 0, 1];
  const ends = [false, false, false, false, false, false, false, true];
  for (let i = 0; i < 8; i += 1) {
    const fr = f.draw();
    assert.equal(fr.path, 'typing');
    assert.equal(fr.blockLines, 1);
    assert.equal(fr.rows.length, 1);
    assert.deepEqual([fr.rows[0].line, fr.rows[0].row, fr.rows[0].reveal], [0, 0, (i + 1) * 10]);
    const p = plan(fr);
    assert.equal(p.visible, ink[i], `draw ${i + 1} ink`);
    assert.equal(fr.ret, rets[i], `draw ${i + 1} ret`);
    assert.equal(f.isTypingEnd(), ends[i], `draw ${i + 1} end`);
    assert.ok(p.lines[0].glyphs.every((g) => g.color === null), 'line 1 carries no colour tag');
  }
  assert.deepEqual(f.snapshot(), {
    width: 1120,
    linesPerPage: 2,
    total: 1,
    pageBase: 0,
    curLine: 1,
    lineW: 71,
    revealed: 0,
    pixel: 10,
    budget: 10,
    complete: false,
    pause: false,
    mode: 1,
    started: [0, 1],
  });
  const fr9 = f.draw();
  assert.equal(fr9.ret, 1);
  assert.deepEqual(fr9.rows.map((r) => [r.line, r.row, r.reveal]), [[0, 0, null]]);
  const p9 = plan(fr9);
  assert.equal(p9.visible, 4);
  const fullGlyphs = roP6DeviceLines(raw, full)[0].glyphs;
  p9.lines[0].glyphs.forEach((g, i) => {
    assert.equal(g.x, fullGlyphs[i].x);
    assert.equal(g.color, null);
  });
});

test('typing (P6-C50): the first tap completes, the second acks (KeyProcPrint -> NextPageTyping)', () => {
  const raw = op64Bytes(2009, 1);
  const { full, f, plan } = talkFontOf(raw);
  f.draw();
  f.draw();
  f.draw(); // R = 30, ink 0
  assert.deepEqual(roP6KeyProcPrint({ active: true, inputType: 1 }, f), { stopVoice: false, gated: false, held: true, ack: false });
  assert.equal(f.snapshot().complete, true);
  assert.equal(f.isTypingEnd(), false, 'pending until the next draw');
  assert.equal(roP6KeyProcPrint({ active: true, inputType: 1 }, f).held, true, 'a second tap before a draw is still held');
  const fr = f.draw();
  assert.deepEqual(fr.rows.map((r) => [r.line, r.row, r.reveal]), [[0, 0, null]]);
  assert.equal(plan(fr).visible, 4);
  const s = f.snapshot();
  assert.deepEqual([s.curLine, s.revealed, s.complete, s.started], [2, 0, false, [0, 2]]);
  assert.equal(f.isTypingEnd(), true);
  assert.deepEqual(roP6KeyProcPrint({ active: true, inputType: 1 }, f), { stopVoice: false, gated: false, held: false, ack: true });
  // Natural path: type to the end, then the first tap acks.
  const { f: f2 } = talkFontOf(raw);
  for (let i = 0; i < 8; i += 1) f2.draw();
  assert.equal(f2.isTypingEnd(), true);
  assert.equal(roP6KeyProcPrint({ active: true, inputType: 1 }, f2).ack, true);
  // Gates (font untouched; empty font so isTypingEnd is already true).
  const g = createRoP6TypingFont();
  const gate = (p) => roP6KeyProcPrint(p, g);
  assert.equal(gate({ active: false, inputType: 1 }).gated, true);
  assert.equal(gate({ inputType: 0, autoCount: 5 }).gated, true);
  assert.equal(gate({ active: true, inputType: 2 }).gated, true);
  assert.equal(g.snapshot().complete, false);
  assert.deepEqual(gate({ active: false, inputType: 0, autoCount: 0 }), { stopVoice: false, gated: false, held: false, ack: true });
  assert.deepEqual(gate({ skip: true, active: true, inputType: 1 }), { stopVoice: true, gated: false, held: false, ack: true });
  assert.equal(gate({ active: true }).gated, false, 'inputType omitted -> 1 (Init)');
  assert.equal(g.snapshot().complete, false);
});

test('typing (P6-C50): block 2009 line 2, the per-draw glyph fit on a 731-px line', () => {
  const raw = op64Bytes(2009, 2);
  const { full, f, plan } = talkFontOf(raw);
  assert.deepEqual(roP6DeviceLines(raw, full).map((l) => l.width), [731]);
  const expectInk = [
    0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 6, 6, 6, 6, 6, 7, 7, 7,
    8, 8, 8, 8, 8, 9, 9, 9, 10, 10, 10, 10, 10, 11, 11, 11, 12, 12, 12, 12, 13, 13, 13, 13,
    14, 14, 14, 15, 15, 15, 15, 16, 16, 16, 16, 17, 17, 17, 17, 18, 18, 18, 19, 19, 20,
  ];
  const inks = [];
  let d = 0;
  for (;;) { // draw before the end check: a fresh lineW = 0 already reports ended
    const fr = f.draw();
    d += 1;
    const p = plan(fr);
    inks.push(p.visible);
    if (d === 11) assert.equal(roP6DeviceTextString(p), '시야를 ');
    if (d === 15) assert.equal(roP6DeviceTextString(p), '시야를 뿌');
    if (d === 73) assert.equal(f.isTypingEnd(), false);
    if (d === 74) assert.equal(f.isTypingEnd(), true);
    if (f.isTypingEnd() || d >= 1000) break;
  }
  assert.equal(d, 74);
  assert.deepEqual(inks, expectInk);
});

test('typing (P6-C50): a two-line page (block 161016 op64 #2) starts line 2 in the draw that ends line 1', () => {
  const raw = op64Bytes(161016, 2);
  const { full, f, plan } = talkFontOf(raw);
  assert.deepEqual(roP6DeviceLines(raw, full).map((l) => l.width), [1098, 982]);
  const frames = {};
  let d = 0;
  for (;;) { // draw before the end check: a fresh lineW = 0 already reports ended
    const fr = f.draw();
    d += 1;
    assert.equal(fr.blockLines, 2, `draw ${d} blockLines`);
    const p = plan(fr);
    frames[d] = { rows: fr.rows.map((r) => [r.line, r.row, r.reveal]), ink: p.lines.map((l) => l.glyphs.filter((g) => !g.sp).length), ret: fr.ret };
    if (f.isTypingEnd() || d >= 1000) break;
  }
  assert.equal(d, 208);
  assert.deepEqual(frames[50].rows, [[0, 0, 500]]);
  assert.equal(frames[50].ink[0], 16);
  assert.deepEqual(frames[107].ink, [34]);
  assert.deepEqual(frames[108].ink, [35]);
  assert.deepEqual(frames[109].ink, [35]);
  assert.deepEqual(frames[110].rows, [[0, 0, 1100], [1, 1, 10]]);
  assert.deepEqual(frames[110].ink, [36, 0]);
  assert.deepEqual(frames[113].rows, [[0, 0, null], [1, 1, 40]]);
  assert.equal(frames[113].ink[1], 1);
  assert.deepEqual(frames[206].rows, [[0, 0, null], [1, 1, 970]]);
  assert.equal(frames[206].ink[1], 28);
  assert.equal(frames[207].ink[1], 28);
  assert.equal(frames[208].ink[1], 29);
  assert.equal(frames[208].ret, 0);
  assert.equal(f.snapshot().curLine, 2);
});

test('typing (P6-C50): device lines drop the layout trailing empty line', () => {
  const raw = op64Bytes(189355, 6);
  assert.equal(Buffer.from(raw).toString('hex'), '07325bed9e8ced8ab85d0b0a');
  const full = layoutAt(raw, 0, 1120);
  assert.equal(full.totalLines, 2);
  assert.deepEqual(full.lines.map((l) => [l.start, l.end, l.width]), [[0, 11, 106], [12, 12, 0]]);
  const dl = roP6DeviceLines(raw, full);
  assert.equal(dl.length, 1);
  assert.equal(dl[0].width, 106);
  let trailing = 0;
  for (const s of op64Sites()) if (s.raw.length && s.raw[s.raw.length - 1] === 0x0a) trailing += 1;
  assert.equal(trailing, 8);
  assert.equal(roP6DeviceLines(enc(''), layoutAt(enc(''), 0, 1120)).length, 0);
  const nl = roP6DeviceLines(enc('\n'), layoutAt(enc('\n'), 0, 1120));
  assert.equal(nl.length, 1);
  assert.equal(nl[0].width, 0);
  assert.throws(() => roP6DeviceLines(raw, layoutAt(raw, 0, 1120, 1)), /rop6-typing-full-layout/);
});

test('typing (P6-C50): paging, the complete-path stale width, skip', () => {
  const mk = (widths) => { const f = createRoP6TypingFont(); f.setTyping({ widths, linesPerPage: 2, pixel: 10 }); return f; };
  const rows = (fr) => fr.rows.map((r) => [r.line, r.row, r.reveal]);
  // Natural path.
  const f = mk([30, 20, 15]);
  assert.deepEqual(rows(f.draw()), [[0, 0, 10]]);
  assert.deepEqual(rows(f.draw()), [[0, 0, 20]]);
  assert.deepEqual(rows(f.draw()), [[0, 0, 30], [1, 1, 10]]);
  assert.deepEqual(rows(f.draw()), [[0, 0, null], [1, 1, 20]]);
  assert.equal(f.isTypingEnd(), true);
  assert.equal(f.isNextPageExist(), 1);
  assert.equal(f.nextPageTyping(true), 1);
  const d5 = f.draw();
  assert.deepEqual(rows(d5), [[2, 0, 10]]);
  assert.equal(d5.blockLines, 1);
  assert.equal(f.snapshot().lineW, 15);
  const d6 = f.draw();
  assert.deepEqual(rows(d6), [[2, 0, 20]]);
  assert.equal(d6.ret, 1);
  assert.equal(f.isTypingEnd(), true);
  assert.equal(f.isNextPageExist(), 0);
  assert.equal(f.nextPageTyping(true), 0);
  // Tap-complete path (device quirk: the tap-completed page keeps the stale width).
  const t = mk([30, 20, 15]);
  assert.equal(t.draw().rows[0].reveal, 10);
  assert.equal(t.nextPageTyping(true), 1);
  assert.deepEqual(rows(t.draw()), [[0, 0, null], [1, 1, null]]);
  const s = t.snapshot();
  assert.deepEqual([s.curLine, s.revealed, s.lineW, s.started], [2, 0, 30, [0, 2]]);
  assert.equal(t.nextPageTyping(true), 1);
  assert.deepEqual(rows(t.draw()), [[2, 0, 10]]);
  assert.equal(t.snapshot().lineW, 30, 'line 2 keeps the earlier line width');
  assert.equal(t.draw().rows[0].reveal, 20);
  assert.equal(t.isTypingEnd(), false);
  const t5 = t.draw();
  assert.equal(t5.rows[0].reveal, 30);
  assert.equal(t5.ret, 1);
  assert.equal(t.isTypingEnd(), true);
  // Skip.
  const k = mk([30, 20, 15]);
  k.setInputTypingSkip(true);
  const ks = k.snapshot();
  assert.deepEqual([ks.complete, ks.curLine, ks.pageBase], [true, 3, 2]);
  assert.equal(k.isTypingEnd(), true);
  const kd = k.draw();
  assert.deepEqual(rows(kd), [[2, 0, null]]);
  assert.equal(kd.blockLines, 1);
  assert.equal(kd.ret, 1);
  const k0 = createRoP6TypingFont();
  k0.setTyping({ widths: [], linesPerPage: 2, pixel: 10 });
  k0.setInputTypingSkip(true);
  assert.equal(k0.snapshot().pageBase, -2);
});

test('typing (P6-C50): mode budgets, backlog pause, the full path', () => {
  const f = createRoP6TypingFont();
  f.setTyping({ widths: [100], linesPerPage: 2, pixel: 10 });
  f.setTagMode(0);
  assert.equal(f.draw().rows[0].reveal, 3);
  assert.equal(f.snapshot().budget, 3);
  f.setTagMode(2);
  assert.equal(f.draw().rows[0].reveal, 33);
  assert.equal(f.snapshot().budget, 30);
  f.setTagMode(1);
  assert.equal(f.draw().rows[0].reveal, 43);
  assert.equal(f.snapshot().budget, 10);
  f.setTagMode(7);
  assert.equal(f.draw().rows[0].reveal, 53);
  assert.equal(f.snapshot().budget, 10, 'an unknown mode keeps the last budget');
  const paused = f.draw({ pause: true });
  assert.equal(paused.rows[0].reveal, 53);
  assert.equal(f.snapshot().pause, true);
  assert.equal(paused.preLines, null, 'the typing path aligns y once (blockLines)');
  // Full path after SetTypingPixel(0) (EventSelect::ShowSelect @0x1b5686).
  f.setTypingPixel(0);
  const full = f.draw();
  assert.equal(full.path, 'full');
  assert.deepEqual(full.rows.map((r) => [r.line, r.row, r.reveal]), [[0, 0, null]]);
  assert.equal(full.blockLines, 1);
  assert.equal(full.preLines, 1, 'the page block min(lpp, total - pageBase) aligns y first (@0x1e5124-@0x1e5144)');
  const st = f.snapshot();
  assert.deepEqual([st.revealed, st.pixel, st.budget], [53, 10, 0]);
  f.setTypingPixel(10);
  assert.equal(f.draw().rows[0].reveal, 63);
  // Zero-width current line stalls (unshipped; min device line width is 12).
  const z = createRoP6TypingFont();
  z.setTyping({ widths: [0, 50], linesPerPage: 2, pixel: 10 });
  const zd = z.draw();
  assert.deepEqual(zd.rows.map((r) => [r.line, r.row, r.reveal]), [[0, 0, null], [0, 0, null]]);
  assert.equal(z.isTypingEnd(), true);
  assert.equal(z.nextPageTyping(true), 0);
});

test('typing (P6-C50): the reveal can run past the w-wide break (CalculateLine at maxW = reveal)', () => {
  const adv = (cp) => (cp === 0x2e ? 4 : cp === 0x42 ? 5 : 10);
  const build = (bytes) => {
    const full = layoutRoP6DeviceText(bytes, { slot: 1, maxWidth: 28, advance: adv });
    const lines = roP6DeviceLines(bytes, full);
    const f = createRoP6TypingFont();
    f.setTyping({ widths: lines.map((l) => l.width), linesPerPage: 2, pixel: 10 });
    return { full, lines, f, plan: (fr) => planRoP6TypingFrame(bytes, full, fr, { slot: 1 }) };
  };
  const a = build(enc('AAB.'));
  assert.deepEqual(a.lines.map((l) => [l.start, l.end, l.width]), [[0, 3, 25], [3, 4, 4]]);
  assert.equal(roP6DeviceTextString(a.plan(a.f.draw())), 'A');
  assert.equal(roP6DeviceTextString(a.plan(a.f.draw())), 'AA');
  const fr3 = a.f.draw();
  assert.deepEqual(fr3.rows.map((r) => [r.line, r.row, r.reveal]), [[0, 0, 30], [1, 1, 10]]);
  const p3 = a.plan(fr3);
  const l0 = p3.lines.find((x) => x.line === 0);
  assert.deepEqual(l0.glyphs.map((g) => g.cp), [0x41, 0x41, 0x42, 0x2e]);
  assert.deepEqual(l0.glyphs.map((g) => g.x), [0, 10, 20, 25]);
  const l1 = p3.lines.find((x) => x.line === 1);
  assert.deepEqual(l1.glyphs.map((g) => g.cp), [0x2e]);
  assert.equal(l1.glyphs[0].x, 0);
  assert.equal(p3.visible, 5);
  assert.equal(a.f.isTypingEnd(), true);
  // A 0x0a stops the walk (no bleed).
  const b = build(enc('AAB\n.'));
  b.f.draw();
  b.f.draw();
  const pb = b.plan(b.f.draw());
  const bl0 = pb.lines.find((x) => x.line === 0);
  assert.deepEqual(bl0.glyphs.map((g) => g.cp), [0x41, 0x41, 0x42]);
  assert.equal(pb.visible, 4);
});

test('typing (P6-C50): the partial line paints at the full-line x and the page-height y', () => {
  const calls = [];
  const ctx = {
    font: '', fillStyle: '', textAlign: '', textBaseline: '', globalAlpha: 1,
    save() {}, restore() {},
    fillText(s, x, y) { calls.push([s, x, y]); },
  };
  const place = { slot: 0, x: 640, y: 659, align: 0x12, fill: 0xffffffff, sx: 1, sy: 1 };
  // block 2009 line 1, draw 5.
  {
    const raw = op64Bytes(2009, 1);
    const { f, plan } = talkFontOf(raw);
    let fr;
    for (let i = 0; i < 5; i += 1) fr = f.draw();
    calls.length = 0;
    const r = paintRoP6DeviceText(ctx, plan(fr), place);
    assert.deepEqual(calls, [['후', 605, 670], ['.', 640, 670]]);
    assert.equal(ctx.font, '38px "RoP6NanumGothic", sans-serif');
    assert.equal(r.glyphs, 2);
    assert.equal(r.lines, 1);
    assert.deepEqual(r.box, { x: 605, y: 637, w: 46, h: 45 });
  }
  // block 161016 op64 #2, draw 50 (one row) and draw 113 (row 1).
  {
    const raw = op64Bytes(161016, 2);
    const { f, plan } = talkFontOf(raw);
    let fr = null;
    for (let i = 0; i < 50; i += 1) fr = f.draw();
    calls.length = 0;
    paintRoP6DeviceText(ctx, plan(fr), place);
    assert.deepEqual(calls[0], ['조', 91, 647]);
    for (let i = 50; i < 113; i += 1) fr = f.draw();
    calls.length = 0;
    paintRoP6DeviceText(ctx, plan(fr), place);
    // line 0 itself contains '서' ("...00서 배속..."); the row-1 서 is the last call.
    assert.deepEqual(calls[calls.length - 1], ['서', 149, 692]);
  }
  // An explicit place.blockLines wins over the plan's.
  calls.length = 0;
  const p = { lines: [{ width: 100, glyphs: [{ cp: 0x41, x: 0, w: 10, color: null }] }], blockLines: 2 };
  paintRoP6DeviceText(ctx, p, { slot: 0, x: 100, y: 100, align: 0x10, fill: 0xffffffff, blockLines: 1 });
  assert.deepEqual(calls, [['A', 100, 111]]);
});

/* The budget-0 ("full") path, drawn while a choice is open (EventSelect::ShowSelect SetTypingPixel(0)
 * @0x1b5686). DrawTypingString aligns y over the page block before it tests the budget, then hands that
 * y to EFont::DrawString, which aligns it again over the whole text. Every expected position below is the
 * THEATER guest's own flDrawText output (row top + ascent 33): EFont::SetTyping / DrawTypingString(const
 * char*) @0x1e5384 / SetTypingPixel / NextPageTyping / SetInputTypingSkip run under Unicorn on the real
 * code with the same op sequence and the port's device advances (fix-batch P6-B012 audit finding A-01). */
test('typing (P6-C50): the full path aligns y twice, the page block then the whole text (native positions)', () => {
  const B = (va, n, hex) => assert.equal(hexAt(va, n), hex, `@0x${va.toString(16)}`);
  B(0x1e5144, 4, 'fff7dcfd'); // bl GetYByAlign: sl = y aligned over min(lpp, total - pageBase) * pitch, both paths
  B(0x1e5364, 18, 'a36a2046029c524603998de81001fff757fd'); // EFont::DrawString(x, y = sl (`mov r2,sl`), w, align, ts)
  B(0x1e5376, 4, '28466de7'); // ret = budget = 0
  B(0x1e4e30, 2, '1746'); // EFont::DrawString keeps y (= sl) in r7
  B(0x1e4e48, 2, '6c61'); // cursor 0: every line from the text start
  B(0x1e4e56, 4, 'fff7f7fd'); // bl GetTxtLineHeightPixel(ts, w) @0x1e4a48
  B(0x1e4e5a, 12, '3946039b02463046fff74dff'); // GetYByAlign(sl, H, align): the second alignment
  B(0x1e4a5c, 20, '00b2002807dde16a431e626801fb03f302fb0030'); // n <= 0 -> 0; n * h + (n - 1) * lineHeight
  B(0x1e4d00, 22, 'dbb2980605d4db064cbfa1eb620008467047881a7047'); // GetYByAlign: bottom y - h, centre y - (h >> 1)

  const calls = [];
  const ctx = {
    font: '', fillStyle: '', textAlign: '', textBaseline: '', globalAlpha: 1,
    save() {}, restore() {},
    fillText(s, x, y) { calls.push([s, x, y]); },
  };
  const paint = (plan, align) => {
    calls.length = 0;
    paintRoP6DeviceText(ctx, plan, { slot: 0, x: 640, y: 659, align, fill: 0xffffffff, sx: 1, sy: 1 });
    return calls.slice();
  };
  const rowHeads = (cs) => { const m = new Map(); for (const c of cs) if (!m.has(c[2])) m.set(c[2], c); return [...m.values()]; };
  const fontOf = (raw) => talkFontOf(raw);
  const run = (f, ops) => { let fr = null; for (const op of ops) fr = op === 'd' ? f.draw() : (op === 't' ? (f.nextPageTyping(true), fr) : (f.setTypingPixel(op), fr)); return fr; };
  const ds = (n) => Array.from({ length: n }, () => 'd');

  // block 2009 op64 #1 "후..." (1 line): 6 typing draws, then the choice opens.
  {
    const { f, plan } = fontOf(op64Bytes(2009, 1));
    const fr = run(f, [...ds(6), 0, 'd']);
    assert.deepEqual([fr.path, fr.preLines, fr.blockLines, fr.ret], ['full', 1, 1, 0]);
    assert.deepEqual(paint(plan(fr), 0x12), [['후', 605, 648], ['.', 640, 648], ['.', 652, 648], ['.', 664, 648]]);
    assert.deepEqual(paint(plan(f.draw()), 0x12)[0], ['후', 605, 648], 'the select form redraws the same frame');
  }
  // block 161016 op64 #2 (2 lines), 112 typing draws: centre, bottom (op63 type 8 -> 0x22) and top.
  {
    const { f, plan } = fontOf(op64Bytes(161016, 2));
    const fr = run(f, [...ds(112), 0, 'd']);
    assert.deepEqual([fr.path, fr.preLines, fr.blockLines], ['full', 2, 2]);
    const p = plan(fr);
    assert.equal(paint(p, 0x12).length, 65);
    assert.deepEqual(rowHeads(paint(p, 0x12)), [['조', 91, 602], ['서', 149, 647]]);
    assert.deepEqual(rowHeads(paint(p, 0x22)), [['조', 91, 512], ['서', 149, 557]]);
    assert.deepEqual(rowHeads(paint(p, 0x02)), [['조', 91, 692], ['서', 149, 737]], 'top: both alignments are identities');
    // SetTypingPixel(10) resumes the typing path: one alignment again.
    f.setTypingPixel(10);
    const back = f.draw();
    assert.deepEqual([back.path, back.preLines, back.blockLines], ['typing', null, 2]);
    assert.deepEqual(paint(plan(back), 0x12)[0], ['조', 91, 647]);
  }
  // Synthetic texts (0x0a forces the device lines): the page block and the text block differ.
  {
    const { f, plan } = fontOf(enc('가나다\n라마\n바사아'));
    const fr = run(f, [...ds(7), 0, 'd']);
    assert.deepEqual([fr.preLines, fr.blockLines], [2, 3]);
    assert.deepEqual(rowHeads(paint(plan(fr), 0x12)), [['가', 588, 580], ['라', 605, 625], ['바', 588, 670]]);
  }
  {
    const five = enc('하나\n둘셋\n넷\n다섯여섯\n일곱');
    const a = fontOf(five);
    const fa = run(a.f, [...ds(8), 't', ...ds(12), 't', 'd', 0, 'd']);
    assert.equal(a.f.snapshot().pageBase, 2);
    assert.deepEqual([fa.preLines, fa.blockLines], [2, 5]);
    assert.deepEqual(rowHeads(paint(a.plan(fa), 0x12)).map((c) => c[2]), [535, 580, 625, 670, 715]);
    const b = fontOf(five);
    b.f.setInputTypingSkip(true); // pageBase (5 - 1) & ~1 = 4
    const fb = run(b.f, ['d', 0, 'd']);
    assert.deepEqual([fb.preLines, fb.blockLines], [1, 5]);
    assert.deepEqual(rowHeads(paint(b.plan(fb), 0x12)), [['하', 605, 558], ['둘', 605, 603], ['넷', 623, 648], ['다', 570, 693], ['일', 605, 738]]);
    const c = fontOf(five);
    const fc = run(c.f, ['d', 'd', 't', 'd', 0, 'd']);
    assert.deepEqual([fc.preLines, fc.blockLines], [2, 5]);
    assert.deepEqual(rowHeads(paint(c.plan(fc), 0x22)).map((x) => x[2]), [377, 422, 467, 512, 557]);
  }
});

test('typing (P6-C50): every shipped op64 line types to its end - census', () => {
  const seen = new Set();
  const histogram = {};
  let sites = 0;
  let unique = 0;
  let minW = Infinity;
  let sumD = 0;
  let maxD = 0;
  let maxBlock = 0;
  let lastRet1 = 0;
  let bleed = 0;
  let unfinished = 0;
  for (const site of op64Sites()) {
    sites += 1;
    const key = Buffer.from(site.raw).toString('hex');
    if (seen.has(key)) continue;
    seen.add(key);
    unique += 1;
    const { full, f, plan } = talkFontOf(site.raw);
    const lines = roP6DeviceLines(site.raw, full);
    histogram[lines.length] = (histogram[lines.length] || 0) + 1;
    for (const l of lines) minW = Math.min(minW, l.width);
    let d = 0;
    let lastFrame = null;
    for (;;) {
      lastFrame = f.draw();
      d += 1;
      for (const row of lastFrame.rows) { // bleed: a typing row whose reveal covers its full line
        if (row.reveal === null) continue;
        const ln = lines[row.line];
        if (!ln || row.reveal < ln.width) continue;
        const pl = plan(lastFrame).lines.find((x) => x.line === row.line);
        if (pl && pl.glyphs.length > ln.glyphs.length) bleed += 1;
      }
      if (f.isTypingEnd() || d >= 1000) break;
    }
    sumD += d;
    if (d > maxD) { maxD = d; maxBlock = site.block; }
    if (!f.isTypingEnd()) unfinished += 1;
    if (lastFrame.ret === 1) lastRet1 += 1;
    const expected = lines.reduce((a, l) => a + Math.max(1, Math.ceil(l.width / 10)), 0) - (lines.length - 1);
    assert.equal(d, expected, `draws for block ${site.block} #${site.nth}`);
    const totalInk = lines.reduce((a, l) => a + l.glyphs.filter((g) => !g.sp).length, 0);
    assert.equal(plan(lastFrame).visible, totalInk, `visible ink for block ${site.block} #${site.nth}`);
  }
  assert.equal(sites, 29929);
  assert.equal(unique, 25886);
  assert.deepEqual(histogram, { 1: 24866, 2: 1020 });
  assert.equal(minW, 12);
  assert.equal(sumD, 1506796);
  assert.equal(maxD, 208);
  assert.equal(maxBlock, 161016);
  assert.equal(lastRet1, 24866);
  assert.equal(bleed, 0);
  assert.equal(unfinished, 0);
});
