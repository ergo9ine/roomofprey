// Consolidated unit suite (2 source files): tests/unit/rop6/rop6-native-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { rop6LinkedUiSounds } from '../../../src/packs/rop6/core/audio.js';
import { createRoP6Boot, createRoP6PlayLoop, ROP6_PLAY_FONT, ROP6_PLAY_MOTION_VERBS } from '../../../src/packs/rop6/core/boot.js';
import { getActiveRoP6PatchPolicy, setActiveRoP6PatchPolicy, STRICT_ORIGINAL_ROP6_POLICY } from '../../../src/packs/rop6/core/patches/policy.js';
import { parseRoP6Script, parseRoP6ScriptFile } from '../../../src/packs/rop6/core/script.js';
import { parseRoP6Tables } from '../../../src/packs/rop6/core/tables.js';
import { createRoP6TypingFont, ROP6_PRINT_INPUT_TYPE_INIT, ROP6_TYPING_DEFAULT_MODE, ROP6_TYPING_MODE_BUDGET, ROP6_TYPING_MODE1_FALLBACK, ROP6_TYPING_MONO_LINES, ROP6_TYPING_PAUSE_FORM, ROP6_TYPING_TALK_LINES, ROP6_TYPING_TALK_PIXEL, roP6KeyProcPrint } from '../../../src/packs/rop6/core/text-print.js';
import { buildRoP6TheaterBundle } from '../../../src/packs/rop6/core/theater-bundle.js';
import { createRoP6TheaterPlay } from '../../../src/packs/rop6/core/theater-play.js';
import { createRoP6TheaterServer } from '../../../src/packs/rop6/core/theater-server.js';
import { createRoP6TheaterState, parseRoP6TheaterDat, serializeRoP6TheaterDat } from '../../../src/packs/rop6/core/theater-state.js';
import { ROP6_INVEN_DETAIL_STYLE } from '../../../src/packs/rop6/render/inventory-painter.js';
import { ROP6_POPUP_BODY_STYLE, ROP6_POPUP_TITLE_STYLE } from '../../../src/packs/rop6/render/popup-paint.js';
import { parseRoP6SpriteSet } from '../../../src/packs/rop6/render/sprite.js';
import { roP6SpriteSlots7 } from '../../../src/packs/rop6/render/spritestate.js';
import { ROP6_BANNER_MAP_STYLE, ROP6_BANNER_MISSION_STYLE, ROP6_ITEMPOP_DESC_STYLE, ROP6_ITEMPOP_NAME_STYLE, ROP6_MONO_STYLE } from '../../../src/packs/rop6/render/talk-extras-painter.js';
import { createRoP6TxtMeasurer, drawRoP6Text, ROP6_TXT_ANSWER_COLOR, roP6MonoPlace, roP6PrintAlign, roP6PrintAnchor, roP6TxtFormRects } from '../../../src/packs/rop6/render/text-painter.js';
import { layoutRoP6DeviceText, paintRoP6DeviceText, parseRoP6FaceMetrics, parseRoP6TagRuns, planRoP6TypingFrame, ROP6_ALTER_CODE_COUNT, ROP6_FONT_FAMILY, ROP6_FONT_SLOTS, ROP6_FONT_STACK, ROP6_TEXT_PALETTE, roP6AlterAdvance, roP6DeviceAdvance, roP6DeviceCharLen, roP6DeviceLines, roP6DeviceTextString, roP6FontCss, roP6SpaceAdvance } from '../../../src/packs/rop6/render/text.js';
import { planRoP6TheaterScreen, roP6TheaterListGeom, roP6TheaterScrollThumb } from '../../../src/packs/rop6/render/theater-paint.js';
import { ROP6_NAMETAG_ALIGN, ROP6_NAMETAG_COLOR_OTHER, ROP6_NAMETAG_COLOR_SAME, rop6TalkNameTag, stripRoP6TagBytes } from '../../../src/packs/rop6/ui/dialogue.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import { ROP6_INVEN_NAME_SIZE } from '../../../src/packs/rop6/ui/inventory-screen.js';
import { buildRoP6TheaterParamLists, buildRoP6TheaterStrings, buildRoP6TheaterTextRule, createRoP6TheaterDraft, createRoP6TheaterParamHold, decodeRoP6TheaterScript, encodeRoP6TheaterDraft, ROP6_THEATER_EDIT_MODE, ROP6_THEATER_EDITOR_CATEGORIES, ROP6_THEATER_EDITOR_CONTENTS, ROP6_THEATER_EDITOR_TAB_W, ROP6_THEATER_GATE_OPEN, ROP6_THEATER_PARAM_HOLD_TICKS, ROP6_THEATER_PARAM_INVALID_KEY, ROP6_THEATER_PREVIEW, ROP6_THEATER_WIRE_COUNT, roP6TheaterAfterChange, roP6TheaterAtoi, roP6TheaterCategory, roP6TheaterChangeIndex, roP6TheaterCheckText, roP6TheaterContentOf, roP6TheaterDecodeParam, roP6TheaterDraftComplete, roP6TheaterEditorTwins, roP6TheaterEditTarget, roP6TheaterEncodeParam, roP6TheaterItemState, roP6TheaterNormScript, roP6TheaterParamList, roP6TheaterParamOpen, roP6TheaterPickerClose, roP6TheaterPickerItems, roP6TheaterPickerSelect, roP6TheaterPrevScript, roP6TheaterSetParam, roP6TheaterSetParamEntry, roP6TheaterStepParam, roP6TheaterString, roP6TheaterWireP, roP6TheaterWithSubType } from '../../../src/packs/rop6/ui/theater-editor-schema.js';
import { ROP6_THM_ROW_LISTS, roP6TheaterHitCells, roP6TheaterOracleStrings, roP6TheaterRowCells, roP6ThmOracleId } from '../../../src/packs/rop6/ui/theater-touch.js';
import { createRoP6TheaterContainer, createRoP6TheaterScrollBar, mountRoP6Theater, ROP6_THEATER_EDITOR_ANIM, ROP6_THEATER_LISTS, ROP6_THEATER_PICKER_ANIM, ROP6_THEATER_PICKER_PAGE, ROP6_THEATER_PICKER_SE, roP6DeltaFrame, roP6DeltaFrameUpdate, roP6TheaterBarTwinLive } from '../../../src/packs/rop6/ui/theater.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import { createLayoutCache } from '../../../src/render/text.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

function withStrictOriginalPolicy(fn) {
  const prev = getActiveRoP6PatchPolicy();
  setActiveRoP6PatchPolicy(STRICT_ORIGINAL_ROP6_POLICY);
  try {
    const out = fn();
    if (out && typeof out.then === 'function') {
      return out.finally(() => setActiveRoP6PatchPolicy(prev));
    }
    setActiveRoP6PatchPolicy(prev);
    return out;
  } catch (err) {
    setActiveRoP6PatchPolicy(prev);
    throw err;
  }
}

// --- tests/rop6-text-render.test.js ---
await __suiteDescribe("rop6-text-render", async () => {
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

 // [p6-PERF] PH-08: the dialogue layout memo

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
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

test('layout: the theater palette @0x86039c is ROP6_TEXT_PALETTE; idx > 9 is counted, never painted as a digit', async () => withStrictOriginalPolicy(async () => {
  const pal = [];
  for (let i = 0; i < 10; i += 1) {
    const w = u32At(0x86039c + 4 * i);
    pal.push(`#${[w & 0xff, (w >>> 8) & 0xff, (w >>> 16) & 0xff].map((v) => v.toString(16).padStart(2, '0')).join('')}`);
  }
  assert.deepEqual(pal, [...ROP6_TEXT_PALETTE]);
  // Block 55107 line 0 (shipped oddball, ROP6-B01 strict-original): "<07>7CCTV ... <07>2외부 잠금<0b><07>에 ...": the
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
}));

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
  const { parseRoP6CostumeCatalog } = await import("../../../src/packs/rop6/render/costume.js");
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

test('typing (P6-C50): paging, the complete-path stale width, skip', () => withStrictOriginalPolicy(() => {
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
  // Tap-complete path (device quirk, ROP6-B13 strict-original: the tap-completed page keeps the stale width).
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
}));

test('typing (P6-C50): mode budgets, backlog pause, the full path', () => withStrictOriginalPolicy(() => {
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
  // Full path after SetTypingPixel(0) (EventSelect::ShowSelect @0x1b5686, ROP6-B13 strict-original).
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
}));

test('typing (P6-C50): the reveal can run past the w-wide break (CalculateLine at maxW = reveal)', () => withStrictOriginalPolicy(() => {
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
}));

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
test('typing (P6-C50): the full path aligns y twice, the page block then the whole text (native positions)', () => withStrictOriginalPolicy(() => {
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
}));

test('typing (P6-C50): every shipped op64 line types to its end - census', () => withStrictOriginalPolicy(() => {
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
  assert.equal(sumD, 1506799); // PG6-32: U+2026 in 394005#4 gets non-zero fallback advance (+3 draws)
  assert.equal(maxD, 208);
  assert.equal(maxBlock, 161016);
  assert.equal(lastRet1, 24866);
  assert.equal(bleed, 0);
  assert.equal(unfinished, 0);
}));
});

// --- tests/rop6-theater-touch.test.js ---
await __suiteDescribe("rop6-theater-touch", async () => {
/** RoP6 theater production-touch oracles (P6-THM / P6-C36).
 *
 * Drives REAL staged blobs through the real mount + tap path: every form
 * 43-56 publishes addressable cells, the five live lists follow the native
 * `ThUiHelper_SContainer` (window/scroll/row-local dispatch), stacked twins
 * resolve, and the 52/53 legs miss on empty lists (offline-dead).
 *
 * P6-C36 (P6-B007): the theater lists share ONE scroll-container model; the
 * row twins are transcribed from the anchored runtime tree (design §1.8) and
 * the row-local dispatch ports `OnKeyPress_ItemList`. Container vectors cite
 * the THEATER guest `libmyst2.theater.5579f076.arm32` (ctor @0x208d49,
 * SetCurrentValue @0x208fa4, __ItemAlignProc @0x209154, etc).
 *
 * P6-C36 (P6-B011): paint rows consume the same `S.list` window; the
 * paint/touch shared-origin invariant is pinned below.
 */

const here = path.dirname(fileURLToPath(__TESTS_URL));
const BLOBS = path.join(here, '..', 'public', 'assets6', 'blobs', 'gameui.png');

function loadStaged() {
  const info = new Uint8Array(fs.readFileSync(path.join(BLOBS, '0.bin')));
  const blobs = {};
  for (let id = 43; id <= 56; id += 1) {
    blobs[id] = new Uint8Array(fs.readFileSync(path.join(BLOBS, `1_${id - 1}.bin`)));
  }
  return { info, blobs };
}

function mountFresh(opts = {}) {
  const { info, blobs } = loadStaged();
  const st = createRoP6TheaterState();
  const server = createRoP6TheaterServer(st, {
    cash: 0,
    buildBundle: (state, story, meta) => buildRoP6TheaterBundle(state, story, meta),
  });
  const tm = mountRoP6Theater({
    blobs, infoBytes: info, server, play: { createRoP6TheaterPlay },
    tables: tables(), gate: ROP6_THEATER_GATE_OPEN, ...opts,
  });
  return { tm, server };
}

function freshTheater() {
  const { tm } = mountFresh();
  tm.enter();
  return tm;
}

/** Seed the offline server, then re-enter so the lists pick the data up. */
function freshTheaterWithServer(seed, opts) {
  const { tm, server } = mountFresh(opts);
  tm.enter();
  if (seed) seed(server);
  tm.enter();
  return { tm, server };
}

function center(rect) {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

function tabTo(tm, name) {
  const r = tm.touchRect(name);
  assert.ok(r, `tab rect ${name}`);
  return tm.tap(r.x + r.w / 2, r.y + r.h / 2);
}

function tapName(tm, name, text) {
  const r = tm.touchRect(name);
  assert.ok(r, `rect ${name} on screen ${tm.state.screen}`);
  const c = center(r);
  return tm.tap(c.x, c.y, text);
}

function tapRow(tm, touchName, tpl, list, row, text) {
  const r = tm.itemRect(tpl, list, row);
  const c = tm.touchRect(touchName);
  assert.ok(r && c, `row rects ${touchName}#${row}`);
  return tm.tap(c.x + c.w / 2, r.y + r.h / 2, text);
}

function cellMap(tm) {
  return new Map(roP6TheaterHitCells(tm).map((c) => [c.name, c]));
}

/** Run `n` guest ticks; return the value sequence. */
function ticks(tm, n) {
  const out = [];
  for (let i = 0; i < n; i += 1) { tm.tick(); out.push(tm.listView().value); }
  return out;
}

function scene(server, title) { server.request('/theater/createscene', { st: title }); }
function story(server, title) { server.request('/theater/createstory', { st: title }); }

// ------------------------------------------------------ container vectors

test('thm list: container vectors match the native scroll model', () => {
  const c = createRoP6TheaterContainer({ viewport: 574 });
  c.setSizes([...Array(11).fill(154), 85]);
  assert.equal(c.state.max, 1205);
  assert.deepEqual([c.state.first, c.state.last, c.state.offset], [0, 3, 0]);
  const seq = (target) => {
    c.setAlignBaseValueByItemIdx(target);
    const v = [];
    for (let i = 0; i < 40 && c.state.value !== c.state.alignTarget; i += 1) { c.update(); v.push(c.state.value); }
    return v;
  };
  assert.deepEqual(seq(3), [119, 208, 275, 325, 363, 391, 412, 428, 440, 449, 456, 461, 462]);
  assert.deepEqual([c.state.first, c.state.last, c.state.offset], [3, 6, 0]);
  assert.deepEqual(seq(6), [581, 670, 737, 787, 825, 853, 874, 890, 902, 911, 918, 923, 924]);
  assert.deepEqual([c.state.first, c.state.last, c.state.offset], [6, 9, 0]);
  assert.deepEqual(seq(11), [998, 1053, 1095, 1126, 1149, 1167, 1180, 1190, 1197, 1203, 1205]);
  assert.deepEqual([c.state.first, c.state.last, c.state.offset], [7, 11, -127]);
  assert.deepEqual(seq(4), [1054, 941, 856, 792, 744, 708, 681, 661, 646, 635, 627, 621, 616]);
  assert.deepEqual([c.state.first, c.state.last, c.state.offset], [4, 7, 0]);
  assert.deepEqual(seq(0), [458, 340, 251, 185, 135, 98, 70, 49, 33, 21, 12, 5, 0]);
  assert.deepEqual([c.state.first, c.state.last, c.state.offset], [0, 3, 0]);
  // Tap during a scroll retargets from the live value.
  c.setAlignBaseValueByItemIdx(3);
  for (let i = 0; i < 3; i += 1) c.update();
  assert.equal(c.state.value, 275);
  c.touchDown(0, 0);
  c.touchUp();
  assert.equal(c.state.alignTarget, 308);
  const rest = [];
  for (let i = 0; i < 20 && c.state.value !== c.state.alignTarget; i += 1) { c.update(); rest.push(c.state.value); }
  assert.deepEqual(rest, [287, 296, 303, 308]);
  assert.equal(c.itemPos(-1), 0);
  assert.equal(c.itemPos(99), 1205);
  // A rebuild without a restore resets the value (NetCB pattern).
  assert.equal(c.state.value, 308);
  c.setSizes([...Array(11).fill(154), 85]);
  assert.equal(c.state.value, 0);
  // TouchMove: d = y - lastY, then value -= d; release aligns.
  const d = createRoP6TheaterContainer({ viewport: 574 });
  d.setSizes([...Array(11).fill(154), 85]);
  d.touchDown(0, 300);
  d.touchMove(0, 200);
  assert.equal(d.state.value, 100);
  assert.equal(d.state.dragging, true);
  d.touchUp();
  assert.equal(d.state.alignTarget, 154);
});

// ------------------------------------------------------ VSBar1 per instance

test('thm list: the container drives its VSBar1 like the native (stale thumb after a shrink)', () => withStrictOriginalPolicy(() => {
  // Port of UIHelper_VScrollBarBase (SetPageLength @0x1f2708, SetMaxValue
  // @0x1f2738, SetCurValue @0x1f2768); the call points are SContainer::Init
  // @0x209764, __SetMaxValue @0x209226-0x20922e and SetCurrentValue
  // @0x20903e-0x209048. The same call sequence run through the REAL code
  // under Unicorn gives these fields (fixer harness: 17000 calls, 0
  // mismatches; the old fresh-only model mismatched 3309).
  const c = createRoP6TheaterContainer({ viewport: 574, barTrack: 562 });
  const pick = (s) => ({ shown: s.shown, max: s.max, len: s.len, maxPos: s.maxPos, pos: s.pos });
  assert.deepEqual(pick(c.bar.state), { shown: false, max: 0, len: 0, maxPos: 0, pos: 0 }, 'Init hides the frame');
  c.setSizes([154, 154, 154, 154, 154, 85]);
  c.setCurrentValue(0, false, true);
  assert.deepEqual(pick(c.bar.state), { shown: true, max: 855, len: 377, maxPos: 185, pos: 0 });
  c.setAlignBaseValueByItemIdx(5);
  for (let i = 0; i < 40 && c.state.value !== c.state.alignTarget; i += 1) c.update();
  assert.equal(c.state.value, 281);
  assert.deepEqual(pick(c.bar.state), { shown: true, max: 855, len: 377, maxPos: 185, pos: 185 });
  // NetCB rebuild after a delete: span 393 <= 574 hides the frame only.
  c.setSizes([154, 154, 85]);
  c.setCurrentValue(c.state.value, false, true);
  assert.deepEqual(pick(c.bar.state), { shown: false, max: 393, len: 377, maxPos: 185, pos: 0 });
  // A re-grow recomputes; a new menu instance starts from the ctor again.
  c.setSizes([154, 154, 154, 154, 85]);
  assert.deepEqual(pick(c.bar.state), { shown: true, max: 701, len: 460, maxPos: 102, pos: 0 });
  c.newBar();
  assert.deepEqual(pick(c.bar.state), { shown: false, max: 0, len: 0, maxPos: 0, pos: 0 });
  // Direct bar vectors: SetCurValue clamps to [0, max]; max == page gives a
  // NaN ratio that vcvt turns into pos 0.
  const b = createRoP6TheaterScrollBar({ track: 562 });
  b.setPageLength(574);
  b.setMaxValue(1779);
  b.setCurValue(9999);
  assert.deepEqual(pick(b.state), { shown: true, max: 1779, len: 181, maxPos: 381, pos: 381 });
  b.setMaxValue(574);
  b.setCurValue(0);
  assert.deepEqual(pick(b.state), { shown: false, max: 574, len: 181, maxPos: 381, pos: 0 });
  // No bar without a track (the container stays usable on its own).
  assert.equal(createRoP6TheaterContainer({ viewport: 574 }).bar, null);
}));

// ------------------------------------------------------ TH-19 reproducer (44)

test('thm list: form-44 rows/scroll/row-local dispatch (TH-19)', () => {
  const { tm, server } = freshTheaterWithServer((s) => { scene(s, 's0'); scene(s, 's1'); scene(s, 's2'); });
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  assert.equal(tm.state.screen, 44);
  let v = tm.listView();
  assert.deepEqual(v.rows.map((r) => r.kind), ['item', 'item', 'item', 'create', 'trailer']);
  assert.deepEqual(v.rows.map((r) => r.size), [154, 154, 154, 154, 85]);
  assert.equal(v.max, 127);
  assert.deepEqual([v.first, v.last, v.offset], [0, 3, 0]);
  // Row 1 Edit clone at (1067,243): open the scene editor for scenes[1] (1-based idx 2).
  assert.equal(tm.tap(1125, 314).intent, 'theater-open-scene');
  assert.equal(tm.state.screen, 54);
  assert.equal(tm.state.selScene, 2);
  tm.back();
  assert.equal(tm.state.screen, 44);
  assert.equal(tm.listView().value, 0);
  // Row 2 (1-based idx 3).
  assert.equal(tm.tap(1125, 468).intent, 'theater-open-scene');
  assert.equal(tm.state.selScene, 3);
  tm.back();
  // Row 2 Play is gated closed (0 scripts) -> miss, screen stays 44.
  assert.equal(tm.tap(1014, 468).intent, 'theater-miss');
  assert.equal(tm.state.screen, 44);
  // The old authored template point no longer routes.
  assert.equal(tm.tap(111, 314).intent, 'theater-miss');
  // Bottom twin -> target max; 8 ticks.
  assert.equal(tm.tap(1251, 633).intent, 'theater-scroll-bottom');
  assert.equal(tm.listView().alignTarget, 127);
  assert.deepEqual(ticks(tm, 8), [35, 62, 82, 97, 108, 116, 122, 127]);
  assert.deepEqual([tm.listView().first, tm.listView().last, tm.listView().offset], [0, 4, -127]);
  // The create slot opens popup 50 scene-create.
  assert.equal(tm.tap(1125, 495).intent, 'theater-popup-open');
  assert.equal(tm.state.popup.form, 50);
  assert.equal(tm.state.popup.mode, 'scene-create');
  tm.state.popup = null;
  // A script in scene 3 (row 2) opens row 2's Play gate.
  server.request('/theater/insertscript', { si: '3', ci: '3', p: '' });
  tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  assert.equal(tm.tap(1014, 468).intent, 'theater-play-start');
});

// ------------------------------------------------------ ten scenes on 44

test('thm list: ten-scene form-44 scroll + backup/restore', () => {
  const { tm } = freshTheaterWithServer((s) => { for (let i = 0; i < 10; i += 1) scene(s, `s${i}`); });
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  assert.equal(tm.tap(1251, 570).intent, 'theater-scroll-down');
  assert.equal(tm.listView().alignTarget, 462);
  assert.deepEqual(ticks(tm, 13), [119, 208, 275, 325, 363, 391, 412, 428, 440, 449, 456, 461, 462]);
  // Row 3 Edit selects scenes[3] (1-based idx 4); back restores the scroll value.
  assert.equal(tm.tap(1125, 166).intent, 'theater-open-scene');
  assert.equal(tm.state.selScene, 4);
  tm.back();
  assert.equal(tm.listView().value, 462);
  // Tabs reset the value.
  tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  assert.equal(tm.listView().value, 0);
  // Mid-scroll a row tap is consumed as a scroll stop.
  assert.equal(tm.tap(1251, 570).intent, 'theater-scroll-down');
  assert.deepEqual(ticks(tm, 3), [119, 208, 275]);
  assert.equal(tm.tap(1125, 166).intent, 'theater-list-scroll');
  assert.equal(tm.state.screen, 44);
  assert.equal(tm.listView().alignTarget, 308);
});

// ------------------------------------------------------ form 48

test('thm list: form-48 header + add + link scroll', () => {
  {
    const { tm } = freshTheaterWithServer((s) => { story(s, 'st'); });
    tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
    assert.equal(tm.tap(1125, 166).intent, 'theater-open-story');
    assert.equal(tm.state.screen, 48);
    const v = tm.listView();
    assert.deepEqual(v.rows.map((r) => r.kind), ['header', 'add', 'trailer']);
    assert.deepEqual(v.rows.map((r) => r.size), [84, 154, 85]);
    assert.equal(v.max, 0);
    assert.deepEqual(tm.touchRect('m_sgStoryNameItem_Touch_EditBtn'), { x: 1062, y: 83, w: 84, h: 84 });
    assert.equal(tm.tap(1104, 125).intent, 'theater-popup-open');
    assert.equal(tm.state.popup.mode, 'story-rename');
    tm.state.popup = null;
    assert.deepEqual(tm.itemRect('m_pnlSceneItemBase', 'm_pnlItemList', 0), { x: 51, y: 173, w: 1134, h: 154 });
    assert.equal(tm.tap(1125, 250).intent, 'theater-link-open');
    assert.equal(tm.state.screen, 49);
  }
  {
    const { tm } = freshTheaterWithServer((s) => {
      story(s, 'st');
      scene(s, 'a'); scene(s, 'b'); scene(s, 'c');
      for (let i = 1; i <= 3; i += 1) s.request('/theater/insertStoryScene', { si: '1', qry: String(i) });
    });
    tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
    tm.tap(1125, 166);
    const v = tm.listView();
    assert.equal(v.max, 211);
    assert.deepEqual([v.first, v.last], [0, 4]);
    assert.equal(tm.tap(1251, 570).intent, 'theater-scroll-down');
    assert.deepEqual(ticks(tm, 10), [56, 98, 130, 154, 172, 185, 195, 203, 209, 211]);
    assert.deepEqual([tm.listView().first, tm.listView().last, tm.listView().offset], [1, 5, -127]);
    assert.equal(tm.touchRect('m_sgStoryNameItem_Touch_EditBtn'), null);
    assert.equal(tm.tap(1104, 125).intent, 'theater-open-scene');
    assert.equal(tm.state.selScene, 2);
  }
});

// ------------------------------------------------------ form 49

test('thm list: form-49 link picker scroll + select', () => {
  const { tm } = freshTheaterWithServer((s) => {
    story(s, 'st');
    for (const c of ['a', 'b', 'c', 'd', 'e']) scene(s, c);
  });
  tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
  tm.tap(1125, 166); // 48
  tm.tap(1125, 250); // Add -> 49
  assert.equal(tm.state.screen, 49);
  const v = tm.listView();
  assert.deepEqual(v.rows.map((r) => r.kind), ['header', 'item', 'item', 'item', 'item', 'item']);
  assert.deepEqual([v.first, v.last], [0, 4]);
  assert.equal(v.max, 263);
  assert.equal(tm.tap(1087, 227).intent, 'theater-select');
  assert.deepEqual([...tm.state.linkSel], [1]);
  assert.equal(tm.tap(1251, 570).intent, 'theater-scroll-down');
  assert.deepEqual(ticks(tm, 11), [69, 121, 160, 189, 211, 228, 240, 249, 256, 261, 263]);
  assert.deepEqual([tm.listView().first, tm.listView().last, tm.listView().offset], [2, 5, -42]);
  assert.equal(tm.tap(1087, 426).intent, 'theater-select');
  assert.deepEqual([...tm.state.linkSel], [1, 4]);
});

// ------------------------------------------------------ form 54

test('thm list: form-54 BG-first rows, edit dispatch, TestPlay', () => {
  const { tm } = freshTheaterWithServer((s) => {
    scene(s, 'sc');
    for (const ci of ['57', '3', '14']) s.request('/theater/insertscript', { si: '1', ci, p: '' });
  });
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  tm.tap(1125, 166);
  assert.equal(tm.state.screen, 54);
  let v = tm.listView();
  assert.deepEqual(v.rows.map((r) => r.kind), ['header', 'bg', 'talk', 'script', 'trailer', 'trailer']);
  assert.deepEqual(v.rows.map((r) => r.size), [88, 88, 163, 88, 85, 168]);
  assert.deepEqual(v.rows.map((r) => r.rowY), [0, 88, 176, 339, 427, 512]);
  assert.equal(v.max, 106);
  assert.deepEqual([v.first, v.last], [0, 5]);
  // Header Edit -> scene-rename; the header is a cloned normal row.
  assert.equal(tm.tap(1105, 125).intent, 'theater-popup-open');
  assert.equal(tm.state.popup.mode, 'scene-rename');
  tm.state.popup = null;
  // BG Edit -> ScriptEditer with the BG command (1-based script_idx 1).
  assert.equal(tm.tap(1105, 213).intent, 'theater-script-edit');
  assert.equal(tm.state.screen, 55);
  assert.equal(tm.state.draft.ci, 57);
  assert.equal(tm.state.selScript, 1);
  tm.back();
  assert.equal(tm.state.screen, 54);
  // Talk Edit -> ci 3.
  assert.equal(tm.tap(1076, 335).intent, 'theater-script-edit');
  assert.equal(tm.state.draft.ci, 3);
  tm.back();
  // Script Edit -> ci 14.
  assert.equal(tm.tap(1105, 464).intent, 'theater-script-edit');
  assert.equal(tm.state.draft.ci, 14);
  tm.back();
  // TestPlay trailer at its live rect.
  assert.deepEqual(tm.touchRect('m_pnlTouch_TestPlayBtn'), { x: 431, y: 601, w: 296, h: 108 });
  assert.equal(tm.tap(651, 655).intent, 'theater-play-start');
  tm.state.playing = null;
  tm.state.screen = 54;
  tm.state.stack = [];
  tm.state.editMode = true;
  // Edit mode: TalkSel toggles scripts[1] (1-based script_idx 2).
  assert.equal(tm.tap(1056, 337).intent, 'theater-select');
  assert.deepEqual([...tm.state.editSel], [2]);
  assert.equal(tm.tap(1056, 120).intent, 'theater-miss');
  assert.equal(tm.touchRect('m_pnlTouch_TestPlayBtn'), null);
  assert.equal(tm.tap(1251, 570).intent, 'theater-scroll-down');
  assert.deepEqual(ticks(tm, 8), [30, 53, 70, 83, 92, 99, 104, 106]);
  assert.deepEqual([tm.listView().first, tm.listView().last, tm.listView().offset], [1, 5, -18]);
});

test('thm list: form-54 talk-first scene lists no data row', () => {
  const { tm } = freshTheaterWithServer((s) => {
    scene(s, 't');
    s.request('/theater/insertscript', { si: '1', ci: '3', p: '' });
  });
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  tm.tap(1125, 166);
  const v = tm.listView();
  assert.deepEqual(v.rows.map((r) => r.kind), ['header', 'trailer', 'trailer']);
  assert.deepEqual(v.rows.map((r) => r.rowY), [0, 88, 173]);
});

// ------------------------------------------------------ top bar (A-04)

test('thm list: the top-bar Edit slot is anchored and toggles edit mode by touch (43/44/48/49/54)', () => {
  // The top bar rides the form's OnResize anchor cascade (@0x243f9c, the
  // same rop6AdjustFormTree pass as the list/scroll subtrees): the shared
  // Edit/EditConfirm slot (al 0x80, authored (-2,0,115,78)) right-anchors to
  // (1167,0,115,78), Help to (1071,0,84,75). Native toggle:
  // SceneMenu::OnAction_TopBar_EditModeBtn @0x22d584 -> __ChangeMode
  // @0x22d3b8 (Edit <-> EditConfirm swap in the same slot).
  const { tm, server } = freshTheaterWithServer((s) => {
    story(s, 'st');
    for (let i = 0; i < 10; i += 1) scene(s, `s${i}`);
    s.request('/theater/insertStoryScene', { si: '1', qry: '1' });
    s.request('/theater/insertscript', { si: '1', ci: '3', p: '' });
  });
  void server;
  const slot = { x: 1167, y: 0, w: 115, h: 78 };
  const checkBar = (id) => {
    assert.equal(tm.state.screen, id);
    assert.deepEqual(tm.touchRect('m_pnlTopBar_Touch_EditBtn'), slot, `${id} Edit`);
    assert.deepEqual(tm.touchRect('m_pnlTopBar_Touch_EditConfirmBtn'), slot, `${id} EditConfirm`);
    assert.deepEqual(tm.touchRect('m_pnlTopBar_Touch_HelpBtn'), { x: 1071, y: 0, w: 84, h: 75 }, `${id} Help`);
    assert.deepEqual(tm.touchRect('m_pnlTopBar_Touch_CancelBtn'), { x: -2, y: 0, w: 81, h: 78 }, `${id} Cancel`);
    // The old R12 cell (Edit shifted +81 onto Help's authored cell) is empty.
    assert.equal(tm.tap(137, 39).intent, 'theater-miss', `${id} old R12 cell`);
    assert.equal(tm.tap(1224, 39).intent, 'theater-edit-on', `${id} Edit by touch`);
    assert.equal(tm.state.editMode, true);
    assert.equal(tm.tap(1224, 39).intent, 'theater-edit-off', `${id} EditConfirm by touch`);
    assert.equal(tm.state.editMode, false);
  };
  checkBar(43);
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  checkBar(44);
  // 44: edit mode reached by touch selects a LATER row after a scroll.
  assert.equal(tm.tap(1251, 570).intent, 'theater-scroll-down');
  ticks(tm, 13);
  assert.equal(tm.listView().value, 462);
  assert.equal(tm.tap(1224, 39).intent, 'theater-edit-on');
  assert.equal(tm.tap(1087, 314).intent, 'theater-select');
  assert.deepEqual([...tm.state.editSel], [tm.state.scenes[4].idx]);
  assert.equal(tm.tap(1224, 39).intent, 'theater-edit-off');
  assert.equal(tm.state.editSel.size, 0);
  tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
  assert.equal(tm.tap(1125, 166).intent, 'theater-open-story');
  checkBar(48);
  // Row 1 (the linked scene, y 173..327) Edit -> 54; back; row 2 Add -> 49.
  assert.equal(tm.tap(1125, 250).intent, 'theater-open-scene');
  checkBar(54);
  tm.back();
  assert.equal(tm.state.screen, 48);
  assert.equal(tm.tap(1125, 404).intent, 'theater-link-open');
  assert.equal(tm.state.screen, 49);
  // 49's top-bar Confirm shares the anchored slot, so it no longer covers
  // Cancel (both were authored at (-2,0); the later Confirm twin won every
  // Cancel tap): Cancel goes back, Confirm links.
  assert.deepEqual(tm.touchRect('m_pnlTopBar_Touch_ConfirmBtn'), slot);
  assert.equal(tm.tap(38, 39).intent, 'theater-back');
  assert.equal(tm.state.screen, 48);
  assert.equal(tm.tap(1125, 404).intent, 'theater-link-open');
  assert.equal(tm.tap(1224, 39).intent, 'theater-link-confirm');
  assert.equal(tm.state.screen, 48);
});

// ------------------------------------------------------ ScrollBtn hold

test('thm list: ScrollBtn hold repeat (form 44)', () => {
  const { tm } = freshTheaterWithServer((s) => { for (let i = 0; i < 10; i += 1) scene(s, `s${i}`); });
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  tm.pressScroll('down');
  const rec = [];
  for (let i = 1; i <= 12; i += 1) {
    tm.tick();
    const v = tm.listView();
    rec.push(`${v.value}/${v.alignTarget}/${v.first}`);
  }
  assert.deepEqual(rec, [
    '0/0/0', '0/0/0', '0/0/0', '0/0/0', '0/0/0', '0/0/0',
    '0/616/0', '158/770/1', '315/924/2', '471/1078/3', '626/1205/4', '774/1205/5',
  ]);
  tm.releaseScroll(true);
  assert.equal(tm.listView().alignTarget, 1205);
  assert.equal(ticks(tm, 20).at(-1), 1205);
  // Press then release: one OnAction step (first + 3).
  tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  tm.listView(); // consume the tab reset before the press
  tm.pressScroll('down');
  tm.releaseScroll(true);
  assert.equal(tm.listView().alignTarget, 462);
  // Release outside: no step.
  tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  tm.listView();
  tm.pressScroll('down');
  tm.releaseScroll(false);
  assert.equal(tm.listView().alignTarget, 0);
});

// ------------------------------------------------------ oracle shape

test('thm oracle: form-43 cells publish post-shift geometry (R11 dock)', () => {
  const tm = freshTheater();
  assert.equal(roP6ThmOracleId(tm), 43);
  const cells = cellMap(tm);
  // Bottom bar docks its panel bottom to 768: panel h=110 -> shift +658.
  const scene = cells.get('m_pnlBottomBar_Touch_SceneBtn');
  assert.ok(scene, 'SceneBtn published');
  assert.equal(scene.y, 658);
  assert.equal(scene.h, 93);
  for (const nm of ['m_pnlBottomBar_Touch_StartBtn', 'm_pnlBottomBar_Touch_StorageBtn',
    'm_pnlBottomBar_Touch_BoardBtn', 'm_pnlBottomBar_Touch_OtherBtn', 'm_pnlTopBar_Touch_CancelBtn',
    'm_pnlStoryItem_Touch_CreateBtn', 'm_pnlStoryItem_Touch_EditBtn']) {
    assert.ok(cells.has(nm), `cell ${nm}`);
  }
  // P6-C36: the row twins are anchored (right edge), not the authored slot.
  const create = cells.get('m_pnlStoryItem_Touch_CreateBtn');
  const edit = cells.get('m_pnlStoryItem_Touch_EditBtn');
  assert.deepEqual([create.x, create.y, create.w, create.h], [1067, 89, 116, 143]);
  assert.deepEqual([edit.x, edit.y, edit.w, edit.h], [1067, 89, 116, 143]);
  const down = cells.get('m_pnlTouch_ScrollBtn_Down');
  assert.deepEqual([down.x, down.y, down.w, down.h], [1223, 539, 57, 63]);
});

test('thm oracle: tab taps walk 43-48 + rows follow the container', () => {
  const tm = freshTheater();
  const legs = [
    ['m_pnlBottomBar_Touch_SceneBtn', 44],
    ['m_pnlBottomBar_Touch_StorageBtn', 45],
    ['m_pnlBottomBar_Touch_BoardBtn', 46],
    ['m_pnlBottomBar_Touch_OtherBtn', 47],
    ['m_pnlBottomBar_Touch_StartBtn', 43],
  ];
  for (const [name, want] of legs) {
    const r = tapName(tm, name);
    assert.equal(r.intent, 'theater-tab', `tab ${name}`);
    assert.equal(tm.state.screen, want, `screen after ${name}`);
    assert.equal(roP6ThmOracleId(tm), want);
  }
  const c47 = cellMap(tm);
  assert.ok(!c47.has('m_pnlTouch_PointShopBtn'), 'back on 43: no 47 cells');
  tapName(tm, 'm_pnlBottomBar_Touch_OtherBtn');
  const cells47 = cellMap(tm);
  for (const nm of ['m_pnlTouch_PointShopBtn', 'm_pnlTouch_PostBoxBtn', 'm_pnlTouch_OptionBtn', 'm_pnlTouch_MainMenuBtn']) {
    assert.ok(cells47.has(nm), `47 cell ${nm}`);
  }
  assert.equal(tapName(tm, 'm_pnlTouch_PointShopBtn').intent, 'theater-pointshop');
  assert.equal(tapName(tm, 'm_pnlTouch_PostBoxBtn').intent, 'theater-postbox');
  assert.equal(tapName(tm, 'm_pnlTouch_OptionBtn').intent, 'theater-option');
  tapName(tm, 'm_pnlBottomBar_Touch_StartBtn');
  // Author a story: row-0 Create -> popup 50 -> confirm with text.
  assert.equal(tapRow(tm, 'm_pnlStoryItem_Touch_CreateBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0).intent, 'theater-popup-open');
  assert.equal(roP6ThmOracleId(tm), 50);
  const c50 = cellMap(tm);
  assert.ok(c50.has('m_pnlTouch_CreateBtn') && c50.has('m_pnlTouch_CloseBtn'), 'popup-50 cells');
  assert.equal(tapName(tm, 'm_pnlTouch_CreateBtn', 'thm story').intent, 'theater-name-confirm');
  assert.equal(tm.state.stories.length, 1);
  // Row oracle: one data row at the native list geometry (1134 wide).
  const rows = roP6TheaterRowCells(tm);
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].key, rows[0].x, rows[0].y, rows[0].w, rows[0].h], ['row0', 51, 89, 1134, 154]);
  // Story Edit -> 48; Add -> 49; confirm with no pick -> 48.
  assert.equal(tapRow(tm, 'm_pnlStoryItem_Touch_EditBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0).intent, 'theater-open-story');
  assert.equal(tm.state.screen, 48);
  assert.equal(tapRow(tm, 'm_pnlSceneItem_Touch_AddBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0).intent, 'theater-link-open');
  assert.equal(tm.state.screen, 49);
  assert.equal(tapName(tm, 'm_pnlBottomBar_Touch_ConfirmBtn').intent, 'theater-link-confirm');
  assert.equal(tm.state.screen, 48);
});

test('thm oracle: link + scene editor + script line + play by taps', () => {
  const tm = freshTheater();
  tapRow(tm, 'm_pnlStoryItem_Touch_CreateBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0);
  tapName(tm, 'm_pnlTouch_CreateBtn', 's1');
  tapName(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  tapRow(tm, 'm_pnlSceneItem_Touch_CreateBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0);
  tapName(tm, 'm_pnlTouch_CreateBtn', 'c1');
  tapName(tm, 'm_pnlBottomBar_Touch_StartBtn');
  tapRow(tm, 'm_pnlStoryItem_Touch_EditBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0);
  tapRow(tm, 'm_pnlSceneItem_Touch_AddBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0);
  assert.equal(tapRow(tm, 'm_pnlSceneItem_Touch_SelectBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0).intent, 'theater-select');
  tapName(tm, 'm_pnlBottomBar_Touch_ConfirmBtn');
  assert.equal(tm.state.screen, 48);
  // Scene Edit -> 54; BG first -> Talk tab 3 (close window, ci 6) by touch.
  assert.equal(tapRow(tm, 'm_pnlSceneItem_Touch_EditBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0).intent, 'theater-open-scene');
  assert.equal(tm.state.screen, 54);
  assert.equal(tm.state.itemEditMode, 1);
  const c54 = cellMap(tm);
  assert.ok(c54.has('m_pnlBottomBar_Touch_TalkBtn') && c54.has('m_pnlTouch_TestPlayBtn'), '54 cells');
  assert.equal(tapName(tm, 'm_pnlBottomBar_Touch_TalkBtn').intent, 'theater-miss');
  assert.equal(tapName(tm, 'm_pnlBottomBar_Touch_BGBtn').intent, 'theater-script-new');
  assert.equal(tm.state.screen, 55);
  tm.tick();
  assert.deepEqual(
    [...cellMap(tm).keys()].sort(),
    ['m_pnlTouch_CancelArea', 'm_pnlTouch_HelpBtn', 'm_pnlTypeB_Touch_Line0_Btn', 'm_pnlTypeB_Touch_Line1_Btn'],
  );
  assert.equal(tapName(tm, 'm_pnlTypeB_Touch_Line0_Btn').intent, 'theater-pick-open');
  assert.equal(tm.state.screen, 56);
  tm.tick();
  assert.equal(tapName(tm, 'm_pnlTouch_ThumbnailArea').intent, 'theater-pick-select');
  run(tm, 4);
  assert.equal(tm.state.screen, 55);
  assert.equal(tapName(tm, 'm_pnlTypeB_Touch_Line1_Btn').intent, 'theater-pick-open');
  tm.tick();
  assert.equal(tapName(tm, 'm_pnlTouch_ThumbnailArea').intent, 'theater-pick-select');
  run(tm, 4);
  assert.equal(tm.state.screen, 55);
  assert.ok(cellMap(tm).has('m_pnlTouch_ConfirmBtn'));
  assert.equal(tapName(tm, 'm_pnlTouch_ConfirmBtn').intent, 'theater-script-confirm');
  run(tm, 3);
  assert.equal(tm.state.scripts.length, 1);
  assert.equal(tapName(tm, 'm_pnlBottomBar_Touch_TalkBtn').intent, 'theater-script-new');
  assert.equal(tm.state.screen, 55);
  assert.ok(cellMap(tm).has('m_pnlTabBtnBase4_Touch'));
  tm.tick();
  const tab3 = center(tm.touchRect('m_pnlTabBtnBase4_Touch#3'));
  const tr = tm.tap(tab3.x, tab3.y);
  assert.equal(tr.intent, 'theater-tab55');
  assert.equal(tr.content, 26);
  assert.equal(tapName(tm, 'm_pnlTouch_ConfirmBtn').intent, 'theater-script-confirm');
  run(tm, 3);
  assert.equal(tm.state.scripts.length, 2);
  assert.equal(tm.state.scripts[1].cmd_idx, 6);
  // Test-play the scene, then play the whole story, by taps.
  assert.equal(tapName(tm, 'm_pnlTouch_TestPlayBtn').intent, 'theater-play-start');
  let r = tm.tap(640, 384);
  assert.ok(r.intent === 'theater-play-step' || r.intent === 'theater-play-end', `scene play tap: ${r.intent}`);
  for (let i = 0; i < 4 && tm.state.screen === 'play'; i += 1) r = tm.tap(640, 384);
  assert.notEqual(tm.state.screen, 'play', 'scene play ends by taps');
  tm.back();
  tm.back();
  assert.equal(tm.state.screen, 43);
  assert.equal(tapRow(tm, 'm_pnlStoryItem_Touch_PlayBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0).intent, 'theater-play-start');
  for (let i = 0; i < 6 && tm.state.screen === 'play'; i += 1) r = tm.tap(640, 384);
  assert.notEqual(tm.state.screen, 'play', 'story play ends by taps');
});

test('thm oracle: 52/53 refuse by miss on empty lists (offline-dead)', () => {
  const tm = freshTheater();
  tapName(tm, 'm_pnlBottomBar_Touch_BoardBtn');
  assert.equal(tm.state.screen, 46);
  assert.deepEqual(tm.state.board ?? [], [], 'board list empty (bridge static)');
  assert.equal(tapName(tm, 'm_pnlTouch_TabAllView').intent, 'theater-board');
  const r = tm.touchRect('m_pnlTouch_BoardItem');
  assert.ok(r, 'board item twin publishes');
  const c = center(r);
  assert.equal(tm.tap(c.x, c.y).intent, 'theater-miss');
  assert.equal(tm.state.screen, 46);
  assert.equal(tapName(tm, 'm_pnlTouch_TabSearch').intent, 'theater-popup-open');
  assert.equal(tapName(tm, 'm_pnlTouch_SearchBtn', 'q').intent, 'theater-name-confirm');
  assert.equal(tm.state.screen, 46);
  tapName(tm, 'm_pnlBottomBar_Touch_StorageBtn');
  assert.equal(tm.state.screen, 45);
  assert.deepEqual(tm.state.storage ?? [], [], 'storage empty (bridge static)');
  assert.equal(roP6TheaterRowCells(tm).length, 0);
});

test('thm oracle: upload form + 48 header rename answer by taps', () => {
  const tm = freshTheater();
  tapRow(tm, 'm_pnlStoryItem_Touch_CreateBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0);
  tapName(tm, 'm_pnlTouch_CreateBtn', 'up1');
  assert.equal(tapRow(tm, 'm_pnlStoryItem_Touch_UploadBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0).intent, 'theater-popup-open');
  assert.equal(roP6ThmOracleId(tm), 51);
  const c51 = cellMap(tm);
  for (const nm of ['m_pnlTouch_InputArea_Name', 'm_pnlTouch_InputArea_Notice', 'm_pnlTouch_UploadBtn',
    'm_pnlTouch_SpoilerLeftBtn', 'm_pnlTouch_SpoilerRightBtn', 'm_pnlTouch_EntryBtn', 'm_pnlTouch_NoEntryBtn']) {
    assert.ok(c51.has(nm), `51 cell ${nm}`);
  }
  assert.equal(tapName(tm, 'm_pnlTouch_SpoilerRightBtn').intent, 'theater-upload-sp');
  assert.equal(tapName(tm, 'm_pnlTouch_EntryBtn').intent, 'theater-upload-entry');
  tm.setUpload({ st: 'up1', ss: 'notice' });
  assert.equal(tapName(tm, 'm_pnlTouch_UploadBtn').intent, 'theater-upload-ok');
  // P6-C36: the 48 header real-child Edit twin now routes (anchored).
  tapRow(tm, 'm_pnlStoryItem_Touch_EditBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0);
  assert.equal(tm.state.screen, 48);
  const editTwin = tm.touchRect('m_sgStoryNameItem_Touch_EditBtn');
  assert.deepEqual(editTwin, { x: 1062, y: 83, w: 84, h: 84 });
  const ec = center(editTwin);
  assert.equal(tm.tap(ec.x, ec.y).intent, 'theater-popup-open');
  assert.equal(tm.state.popup.mode, 'story-rename');
});

test('thm oracle: strings serialize + 54 native rows + row-list coverage', () => {
  const tm = freshTheater();
  const s = roP6TheaterOracleStrings(tm);
  assert.ok(s.hits.includes('m_pnlBottomBar_Touch_SceneBtn:'), 'hits join');
  assert.equal(s.rows, '', 'no rows on empty 43');
  assert.deepEqual(Object.keys(ROP6_THM_ROW_LISTS).map(Number).sort((a, b) => a - b),
    [43, 44, 45, 46, 48, 49, 54], 'row lists cover every listed form');
  // 54 BG-first: bg (normal 88), talk (163), script (88); the header is not a
  // data row.
  const { tm: t2 } = freshTheaterWithServer((srv) => {
    scene(srv, 'c');
    for (const ci of ['57', '3', '14']) srv.request('/theater/insertscript', { si: '1', ci, p: '' });
  });
  tabTo(t2, 'm_pnlBottomBar_Touch_SceneBtn');
  t2.tap(1125, 166);
  const rows = roP6TheaterRowCells(t2);
  assert.deepEqual(rows.map((r) => r.key), ['row0', 'row1', 'row2']);
  assert.deepEqual(rows.map((r) => r.h), [88, 163, 88]);
});

// ---------------------------------------------- P6-C36 shared coordinate model

/** Pin the paint/touch shared-origin invariant for the active list:
 *  paint rows and touch rows derive from the same `S.list` window and the
 *  same anchored template, and the thumb is the same VSBar1 geometry. */
function checkShared(tm) {
  const v = tm.listView();
  const id = v.form;
  const g = roP6TheaterListGeom(tm.mounted.get(id), id);
  assert.ok(g, `geom ${id}`);
  const list = { x: 51, y: 89, w: 1134, h: 574 };
  const ops = planRoP6TheaterScreen(tm.state, tm.mounted);
  const INSIDE = new Set(['row', 'header', 'storyName', 'slot', 'slotBuy', 'testPlay']);
  for (const o of ops) {
    if (!INSIDE.has(o.op)) continue;
    assert.ok(o.rect.h > 0 && o.rect.w > 0, `${o.op} non-empty`);
    assert.ok(o.rect.x >= list.x && o.rect.y >= list.y
      && o.rect.x + o.rect.w <= list.x + list.w && o.rect.y + o.rect.h <= list.y + list.h,
    `${o.op} ${JSON.stringify(o.rect)} inside`);
  }
  const CLONE = new Set(['item', 'create', 'add', 'bg', 'script', 'talk', 'header']);
  const cloneRow = (r) => CLONE.has(r.kind) && !(r.kind === 'header' && r.name);
  const wantRows = v.rows.filter((r) => r.visible && cloneRow(r)
    && 89 + r.rowY < 663 && 89 + r.rowY + r.size > 89).map((r) => r.index);
  const rowOps = ops.filter((o) => o.op === 'row');
  assert.deepEqual(rowOps.map((o) => o.at), wantRows, 'clone row set');
  for (const o of rowOps) {
    const vr = v.rows[o.at];
    assert.deepEqual(o.full, vr.rect, `row ${o.at} full = view rect`);
    assert.equal(o.full.h, vr.size, `row ${o.at} h = size`);
  }
  const mode = (tm.state.editMode && ROP6_THEATER_LISTS[id].editable) ? 'edit' : 'normal';
  for (const o of rowOps) {
    const kindTwins = ROP6_THEATER_LISTS[id].twins[o.kind];
    const twins = mode === 'edit' ? (kindTwins?.edit ?? []) : (kindTwins?.normal ?? []);
    for (const [name] of twins) {
      const t = tm.rowTouchRect(name, o.at);
      if (t === null) continue;
      const cell = g.templates.get(o.tpl).cells.find((c) => c.name === name);
      assert.ok(cell, `cell ${name}`);
      assert.deepEqual(
        { x: t.x - o.full.x, y: t.y - o.full.y, w: t.w, h: t.h },
        cell.rel, `twin ${name} row ${o.at}`,
      );
    }
  }
  const tp = ops.find((o) => o.op === 'testPlay');
  const tpRect = tm.touchRect('m_pnlTouch_TestPlayBtn');
  if (tp) {
    assert.ok(tpRect, 'testPlay touchRect present');
    assert.deepEqual({ x: tpRect.x - tp.full.x, y: tpRect.y - tp.full.y }, { x: 380, y: 0 });
  } else {
    assert.equal(tpRect, null, 'testPlay touchRect null without op');
  }
  const hd = ops.find((o) => o.op === 'header' && o.form === 48);
  const hdRect = tm.touchRect('m_sgStoryNameItem_Touch_EditBtn');
  if (hd) {
    assert.ok(hdRect, '48 header touchRect present');
    assert.deepEqual({ x: hdRect.x - hd.full.x, y: hdRect.y - hd.full.y }, { x: 952, y: -6 });
  } else {
    assert.equal(hdRect, null, '48 header touchRect null without op');
  }
  // The thumb is the menu's own VSBar1 as the container drove it (S.list.bar,
  // A-02); while its frame is shown it equals the fresh-instance model of the
  // same (span, value).
  const bar = ops.find((o) => o.op === 'scrollbar');
  const span = v.rows.reduce((a, x) => a + x.size, 0);
  assert.equal(v.bar.max, span, 'bar span = container span');
  if (v.bar.len > 0) {
    assert.ok(bar, 'bar op present while the thumb has a length');
    assert.equal(bar.shown, v.bar.shown, 'frame state');
    assert.equal(bar.thumb.rect.y - 95, v.bar.pos, 'thumb pos');
    assert.equal(bar.thumb.rect.h, v.bar.len, 'thumb len');
  } else {
    assert.equal(bar, undefined, 'bar op absent without a thumb');
  }
  const th = roP6TheaterScrollThumb({ span, page: 574, track: 562, cur: v.value });
  if (v.bar.shown) assert.deepEqual({ len: v.bar.len, pos: v.bar.pos }, { len: th.len, pos: th.pos }, 'shown = fresh model');
  else assert.equal(th, null, 'hidden frame = fresh model hidden');
}

test('thm list: paint rows and touch rows share one coordinate model (43/44/48/49/54)', () => {
  // 43, five stories: settle to the bottom window 2..6, open row 3.
  {
    const { tm } = freshTheaterWithServer((s) => { for (let i = 0; i < 5; i += 1) story(s, `s${i}`); });
    checkShared(tm);
    assert.equal(tm.tap(1251, 633).intent, 'theater-scroll-bottom');
    ticks(tm, 3);
    assert.equal(tm.listView().value, 259);
    checkShared(tm);
    ticks(tm, 9);
    const v = tm.listView();
    assert.equal(v.value, 435);
    assert.deepEqual([v.first, v.last], [2, 6]);
    checkShared(tm);
    assert.equal(tm.tap(1125, 187).intent, 'theater-open-story');
    assert.equal(tm.state.selStory, 4);
    tm.back();
    assert.equal(tm.state.screen, 43);
    assert.equal(tm.listView().value, 435);
  }
  // 44, ten scenes: edit mode Select on the settled row 4 (1-based idx 5).
  {
    const { tm } = freshTheaterWithServer((s) => { for (let i = 0; i < 10; i += 1) scene(s, `s${i}`); });
    tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
    checkShared(tm);
    assert.equal(tm.tap(1251, 570).intent, 'theater-scroll-down');
    ticks(tm, 3);
    assert.equal(tm.listView().value, 275);
    checkShared(tm);
    ticks(tm, 10);
    assert.equal(tm.listView().value, 462);
    checkShared(tm);
    // Edit mode by touch on the anchored top-bar Edit slot (A-04).
    assert.equal(tm.tap(1224, 39).intent, 'theater-edit-on');
    checkShared(tm);
    assert.equal(tm.tap(1087, 314).intent, 'theater-select');
    assert.ok(tm.state.editSel.has(5));
    const ops = planRoP6TheaterScreen(tm.state, tm.mounted);
    assert.equal(ops.find((o) => o.op === 'row' && o.at === 4).selected, true);
  }
  // 48, three links: a top-clipped row 1 Edit still routes.
  {
    const { tm } = freshTheaterWithServer((s) => {
      story(s, 'st');
      for (const c of ['a', 'b', 'c']) scene(s, c);
      for (let i = 1; i <= 3; i += 1) s.request('/theater/insertStoryScene', { si: '1', qry: String(i) });
    });
    tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
    tm.tap(1125, 166);
    checkShared(tm);
    assert.equal(tm.tap(1251, 570).intent, 'theater-scroll-down');
    ticks(tm, 10);
    assert.equal(tm.listView().value, 211);
    checkShared(tm);
    assert.equal(tm.tap(1125, 97).intent, 'theater-open-scene');
    assert.equal(tm.state.selScene, 1);
  }
  // 49, five scenes: a top-clipped row 2 Select still routes.
  {
    const { tm } = freshTheaterWithServer((s) => {
      story(s, 'st');
      for (const c of ['a', 'b', 'c', 'd', 'e']) scene(s, c);
    });
    tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
    tm.tap(1125, 166);
    tm.tap(1125, 250);
    checkShared(tm);
    assert.equal(tm.tap(1251, 570).intent, 'theater-scroll-down');
    ticks(tm, 11);
    assert.equal(tm.listView().value, 263);
    checkShared(tm);
    assert.equal(tm.tap(1087, 139).intent, 'theater-select');
    assert.deepEqual([...tm.state.linkSel], [2]);
  }
  // 54, BG-first: a top-clipped BG Edit opens the editor; edit mode shares too.
  {
    const { tm } = freshTheaterWithServer((s) => {
      scene(s, 'sc');
      for (const ci of ['57', '3', '14']) s.request('/theater/insertscript', { si: '1', ci, p: '' });
    });
    tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
    tm.tap(1125, 166);
    checkShared(tm);
    assert.equal(tm.tap(1251, 570).intent, 'theater-scroll-down');
    ticks(tm, 8);
    assert.equal(tm.listView().value, 106);
    checkShared(tm);
    assert.equal(tm.tap(1105, 119).intent, 'theater-script-edit');
    assert.equal(tm.state.draft.ci, 57);
    tm.back();
    assert.equal(tm.state.screen, 54);
    assert.equal(tm.tap(1224, 39).intent, 'theater-edit-on');
    checkShared(tm);
  }
});

// ---- P6-C37 (P6-B014): editor schema

const XLSX = path.join(here, '..', 'public', 'assets6', 'blobs', 'xlsx.png', 'container.bin');
let TABLES = null;
const tables = () => (TABLES ??= parseRoP6Tables(new Uint8Array(fs.readFileSync(XLSX))));
const S = (ci, params) => ({ ci, params });
const openLists = () => buildRoP6TheaterParamLists(tables(), ROP6_THEATER_GATE_OPEN);
const gate = (g) => ({ ...ROP6_THEATER_GATE_OPEN, ...g });
const D = (L, c, o = {}) => createRoP6TheaterDraft(c, { lists: L, scripts: [], at: null, keepLast: true, ...o });
const E = (L, d) => { const e = encodeRoP6TheaterDraft(d, L); return [e.ci, e.params]; };

test('thm schema: categories/tabs follow SetCmdCategory @0x229c7c', () => {
  assert.deepEqual(
    ROP6_THEATER_EDITOR_CATEGORIES.map((c) => [c.cat, c.mode, c.tabs, c.first, c.twin]),
    [
      [1, 2, 1, 1, 'm_pnlBottomBar_Touch_BGBtn'],
      [2, 3, 6, 2, 'm_pnlBottomBar_Touch_ScreenEffBtn'],
      [3, 4, 4, 8, 'm_pnlBottomBar_Touch_CameraBtn'],
      [4, 5, 5, 12, 'm_pnlBottomBar_Touch_SoundBtn'],
      [5, 6, 1, 17, 'm_pnlBottomBar_Touch_DelayBtn'],
      [6, 7, 5, 18, 'm_pnlBottomBar_Touch_CharBtn'],
      [7, 8, 4, 23, 'm_pnlBottomBar_Touch_TalkBtn'],
    ],
  );
  assert.equal(roP6TheaterCategory(0), null);
  assert.equal(roP6TheaterCategory(8), null);
  assert.equal(roP6TheaterContentOf(2, -1), 0);
  assert.equal(roP6TheaterContentOf(2, 6), 0);
  assert.deepEqual(ROP6_THEATER_EDITOR_TAB_W, { 2: 643, 3: 429, 4: 322, 5: 258, 6: 214 });
  const strings = buildRoP6TheaterStrings(tables());
  const labels = ROP6_THEATER_EDITOR_CATEGORIES.map((c) => (
    c.tabKey
      ? Array.from({ length: c.tabs }, (_, i) => roP6TheaterString(strings, c.tabKey.replace('%d', String(i))))
      : []
  ));
  assert.deepEqual(labels, [
    [],
    ['암전', '커버', '진동', '집중선', '상하 집중선', '흑백'],
    ['이동', '확대/확대 해제', '포커스', '포커스 해제'],
    ['배경음', '효과음', '환경음', '음량 조정', '음성'],
    [],
    ['복장 설정', '인물 등장', '표정 변경', '인물 퇴장', '모두 퇴장'],
    ['대사', '독백(순차)', '독백(일제)', '대사창 닫기'],
  ]);
  assert.equal(ROP6_THEATER_EDITOR_CONTENTS[0], null);
  const areaB = new Set([1, 18, 19, 20, 21]);
  const areaC = new Set([16, 22, 23, 24, 25, 26]);
  for (let c = 1; c <= 26; c += 1) {
    const C = ROP6_THEATER_EDITOR_CONTENTS[c];
    assert.equal(roP6TheaterContentOf(C.cat, C.tab), c);
    assert.equal(C.area, areaB.has(c) ? 'B' : (areaC.has(c) ? 'C' : 'A'));
  }
});

test('thm schema: content descriptors follow __SetContentControl @0x21afc4 (native run)', () => {
  const SCC = {
    1: [['bg_0', 0, 40, 1, 'B0'], ['bg_1', 1, 42, 1, 'B1']],
    2: [['fade_0', 0, 30, 0, 'A0'], ['fade_1', 1, 31, 0, 'A1'], ['fade_2', 2, 2, 0, 'A2']],
    3: [['cover_0', 0, 32, 0, 'A0'], ['cover_1', 1, 33, 0, 'A1'], ['cover_2', 2, 2, 0, 'A2']],
    4: [['shake_0', -1, 34, 0, 'A0s'], ['shake_1', 0, 34, 0, 'A1']],
    5: [['focus_0', -1, 35, 0, 'A0s'], ['focus_1', 0, 35, 0, 'A1']],
    6: [['hfocus_0', -1, 36, 0, 'A0s'], ['hfocus_1', 0, 36, 0, 'A1']],
    7: [['gray_0', -1, 37, 0, 'A0s'], ['gray_1', 0, 37, 0, 'A1']],
    8: [['cmove_0', 0, 50, 0, 'A0'], ['cmove_1', 1, 55, 0, 'A1']],
    9: [['czoom_0', 0, 50, 0, 'A0'], ['czoom_1', 1, 53, 0, 'A1'], ['czoom_2', 2, 54, 0, 'A2']],
    10: [['cfocus_in_0', 0, 56, 0, 'A0'], ['cfocus_in_1', 1, 51, 0, 'A1'], ['cfocus_in_2', 2, 52, 0, 'A2']],
    11: [['cfocus_out_0', 0, 52, 0, 'A1']],
    12: [['bgm_1', 0, 10, 0, 'A1'], ['bgm_2', 1, 15, 0, 'A2']],
    13: [['se_0', -1, 11, 0, 'A0'], ['se_1', 0, 12, 0, 'A1'], ['se_2', 1, 15, 0, 'A2']],
    14: [['amb_snd_1', 0, 13, 0, 'A1'], ['amb_snd_2', 1, 15, 0, 'A2']],
    15: [['snd_vol_0', -1, 17, 0, 'A0'], ['snd_vol_1', 0, 16, 0, 'A1'], ['snd_vol_2', 1, 15, 0, 'A2']],
    16: [['char_ra_0', -1, 27, 1, 'C0'], ['char_ra_1', 0, 14, 0, 'C6']],
    17: [['delay_0', 0, 2, 0, 'A1']],
    18: [['char_costume_0', 0, 26, 1, 'B0'], ['char_costume_1', 1, 24, 1, 'B1'], ['char_costume_2', 2, 25, 1, 'B2']],
    19: [['char_appear_0', 0, 26, 1, 'B0'], ['char_appear_1', 1, 21, 1, 'B3'], ['char_appear_2', 2, 22, 1, 'B4'], ['char_appear_3', 3, 23, 1, 'B5']],
    20: [['char_motion_0', 0, 26, 1, 'B0'], ['char_motion_1', 1, 22, 1, 'B4'], ['char_motion_2', 2, 23, 1, 'B5']],
    21: [['char_leave_0', 0, 26, 1, 'B0']],
    22: [['char_leave_all_0', -1, 0, 0, 'C7']],
    23: [['dialog_0', 0, 20, 1, 'C0'], ['dialog_1', 1, 60, 1, 'C1']],
    24: [['mono_order_0', 0, 60, 1, 'C2'], ['mono_order_1', 1, 2, 1, 'C4'], ['mono_order_2', 2, 2, 1, 'C5']],
    25: [['mono_once_0', 0, 60, 1, 'C2'], ['mono_once_1', 1, 2, 1, 'C3'], ['mono_once_2', 2, 2, 1, 'C4'], ['mono_once_3', 3, 2, 1, 'C5']],
    26: [['wnd_close_0', -1, 0, 0, 'C7']],
  };
  const playSites = [];
  for (let c = 1; c <= 26; c += 1) {
    const C = ROP6_THEATER_EDITOR_CONTENTS[c];
    assert.deepEqual(
      C.params.map((p) => [p.key.slice(15), p.slot, p.list, p.kind, p.line]),
      SCC[c],
      `content ${c}`,
    );
    C.params.forEach((p, k) => { if (p.play) playSites.push([c, k]); });
  }
  assert.deepEqual(playSites, [[12, 0], [13, 1], [14, 0], [16, 1]]);
  assert.equal(ROP6_THEATER_EDITOR_CONTENTS[22].params[0].textKey, 'cmd_param_text_char_leave_all_0');
  assert.equal(ROP6_THEATER_EDITOR_CONTENTS[26].params[0].textKey, 'cmd_param_text_wnd_close_0');
  const strings = buildRoP6TheaterStrings(tables());
  assert.equal(roP6TheaterString(strings, ROP6_THEATER_PARAM_INVALID_KEY), '없음');
  assert.equal(roP6TheaterString(strings, 'no_such_key'), '');
  assert.deepEqual(
    ROP6_THEATER_EDITOR_CONTENTS[19].params.map((p) => roP6TheaterString(strings, p.key)),
    ['인물', '위치', '방향', '표정'],
  );
  assert.deepEqual(
    ROP6_THEATER_EDITOR_CONTENTS[15].params.map((p) => roP6TheaterString(strings, p.key)),
    ['분류', '진행 시간', '음량'],
  );
  assert.deepEqual([...roP6TheaterEditorTwins(12)], [
    ['m_pnlTypeA_Touch_Line1_LBtn', { k: 0, action: 'prev' }],
    ['m_pnlTypeA_Touch_Line1_RBtn', { k: 0, action: 'next' }],
    ['m_pnlTypeA_Touch_Line1_PlayBtn', { k: 0, action: 'preview' }],
    ['m_pnlTypeA_Touch_Line2_LBtn', { k: 1, action: 'prev' }],
    ['m_pnlTypeA_Touch_Line2_RBtn', { k: 1, action: 'next' }],
  ]);
  assert.deepEqual([...roP6TheaterEditorTwins(4)], [
    ['m_pnlTypeA_Touch_Line1_LBtn', { k: 1, action: 'prev' }],
    ['m_pnlTypeA_Touch_Line1_RBtn', { k: 1, action: 'next' }],
  ]);
  assert.deepEqual([...roP6TheaterEditorTwins(19)], [
    ['m_pnlTypeB_Touch_Line0_Btn', { k: 0, action: 'pick' }],
    ['m_pnlTypeB_Touch_Line3_Btn', { k: 1, action: 'pick' }],
    ['m_pnlTypeB_Touch_Line4_Btn', { k: 2, action: 'pick' }],
    ['m_pnlTypeB_Touch_Line5_Btn', { k: 3, action: 'pick' }],
  ]);
  assert.deepEqual([...roP6TheaterEditorTwins(23)], [
    ['m_pnlTypeC_Touch_Line0_Btn', { k: 0, action: 'pick' }],
    ['m_pnlTypeC_Touch_Line1_Btn', { k: 1, action: 'text' }],
  ]);
  assert.deepEqual([...roP6TheaterEditorTwins(16)], [
    ['m_pnlTypeC_Touch_Line0_Btn', { k: 0, action: 'pick' }],
    ['m_pnlTypeC_Touch_Line6_LBtn', { k: 1, action: 'prev' }],
    ['m_pnlTypeC_Touch_Line6_RBtn', { k: 1, action: 'next' }],
    ['m_pnlTypeC_Touch_Line6_PlayBtn', { k: 1, action: 'preview' }],
  ]);
  assert.equal(roP6TheaterEditorTwins(22).size, 0);
  assert.equal(roP6TheaterEditorTwins(26).size, 0);
  const allTwins = new Set();
  for (let c = 1; c <= 26; c += 1) {
    for (const k of roP6TheaterEditorTwins(c).keys()) allTwins.add(k);
  }
  assert.equal(allTwins.has('m_pnlTypeA_Touch_Line2_CBtn'), false);
  assert.equal(allTwins.has('m_pnlTypeA_Touch_Line1_OffBtn'), false);
  assert.equal(allTwins.has('m_pnlTypeA_Touch_Line0_PlayBtn'), false);
});

test('thm schema: edit routing follows __GetItemEditMode @0x23499c + SetInitData @0x229f18', () => withStrictOriginalPolicy(() => {
  assert.deepEqual(ROP6_THEATER_EDIT_MODE, {
    3: 8, 6: 8, 7: 8, 8: 8, 13: 3, 14: 5, 15: 5, 16: 5, 17: 5, 20: 8, 21: 6, 23: 7, 24: 7, 25: 7, 27: 7,
    29: 3, 30: 3, 35: 3, 36: 3, 37: 3, 38: 3, 43: 3, 55: 7, 57: 2, 58: 4, 59: 4, 60: 4, 61: 4,
  });
  assert.deepEqual(roP6TheaterNormScript({ cmd_idx: 3, param: [7, null, 'hi'] }), { ci: 3, params: ['7', '', 'hi'] });
  const T = (ci, p = []) => {
    const t = roP6TheaterEditTarget(S(ci, p));
    return t.mode ? [t.mode, t.cat, t.tab, t.content] : [0];
  };
  const cases = [
    [[3], [8, 7, 0, 23]],
    [[6], [8, 7, 3, 26]],
    [[7], [8, 7, 1, 24]],
    [[8], [8, 7, 2, 25]],
    [[13], [3, 2, 2, 4]],
    [[14], [5, 4, 0, 12]],
    [[15], [5, 4, 3, 15]],
    [[16, ['x', '1']], [5, 4, 1, 13]],
    [[16, ['x', '0']], [5, 4, 2, 14]],
    [[16], [5, 4, 2, 14]],
    [[17], [5, 4, 3, 15]],
    [[20], [8, 4, 4, 16]],
    [[21], [6, 5, 0, 17]],
    [[23], [7, 6, 1, 19]],
    [[24], [7, 6, 3, 21]],
    [[25], [7, 6, 2, 20]],
    [[27], [7, 6, 4, 22]],
    [[29], [3, 2, 0, 2]],
    [[30], [3, 2, 0, 2]],
    [[35], [3, 2, 3, 5]],
    [[36], [3, 2, 4, 6]],
    [[37], [3, 2, 1, 3]],
    [[38], [3, 2, 1, 3]],
    [[43], [3, 2, 5, 7]],
    [[55], [7, 6, 0, 18]],
    [[57], [2, 1, 0, 1]],
    [[58], [4, 3, 2, 10]],
    [[59], [4, 3, 3, 11]],
    [[60], [4, 3, 1, 9]],
    [[61], [4, 3, 0, 8]],
  ];
  for (const [[ci, p], want] of cases) assert.deepEqual(T(ci, p), want, `ci ${ci}`);
  for (const ci of [1, 4, 5, 18, 19, 22, 26, 56]) assert.deepEqual(T(ci), [0], `ci ${ci} no edit`);
}));

test('thm schema: wire p follows GetNetworkSendScpData @0x20f8a0; ingest follows DecodeParam @0x20f6b0', () => withStrictOriginalPolicy(() => {
  const s27 = tables().sheets.SET_27;
  const row27 = (ci) => new DataView(s27.rows.buffer, s27.rows.byteOffset + ci * s27.stride, s27.stride);
  assert.deepEqual(Object.keys(ROP6_THEATER_WIRE_COUNT), Object.keys(ROP6_THEATER_EDIT_MODE));
  for (const [k, count] of Object.entries(ROP6_THEATER_WIRE_COUNT)) {
    assert.equal(count, row27(Number(k)).getUint16(8, true), `set 27 count ci ${k}`);
  }
  assert.equal(roP6TheaterEncodeParam('a,b\nc'), 'a{c}b{n}c');
  assert.equal(roP6TheaterWireP(3, ['3', '-1', 'Hi,\nthere']), '3,-1,Hi{c}{n}there');
  assert.equal(roP6TheaterWireP(3, ['-1', '-1', '']), '-1,-1,');
  assert.equal(roP6TheaterWireP(27, []), '');
  assert.equal(roP6TheaterWireP(6, ['x']), '');
  assert.equal(roP6TheaterWireP(23, ['5', '2', '1', '7', 'x']), '5,2,1,7');
  assert.equal(roP6TheaterWireP(16, ['37', '1', '1', '0', '1', '50']), '37,1,1,0,1,50');
  assert.equal(roP6TheaterWireP(99, ['1']), '');
  assert.equal(roP6TheaterWireP(0, []), '');
  assert.equal(roP6TheaterDecodeParam('Hi{c}{n}there'), 'Hi,{n}there');
  assert.equal(roP6TheaterDecodeParam('{c}{c}'), ',,');
  // Server round trip.
  const st = createRoP6TheaterState();
  const srv = createRoP6TheaterServer(st, {
    cash: 0,
    buildBundle: (state, s, meta) => buildRoP6TheaterBundle(state, s, meta),
  });
  srv.request('/theater/createscene', { st: 'sc' });
  const res = JSON.parse(srv.request('/theater/insertscript', {
    si: '1',
    ci: '3',
    p: roP6TheaterWireP(3, ['3', '-1', 'Hi,\nthere']),
  }));
  assert.deepEqual(res.script_json[0].param, ['3', '-1', 'Hi{c}{n}there']);
  assert.deepEqual(res.script_json[0].param.map(roP6TheaterDecodeParam), ['3', '-1', 'Hi,{n}there']);
}));

test('thm schema: catalogs follow ThUiHelper_ScriptParamMgr @0x209f54 over the shipped xlsx', () => withStrictOriginalPolicy(() => {
  assert.throws(() => buildRoP6TheaterParamLists(tables()), TypeError);
  const L = openLists();
  const sizes = [
    [1, 7], [2, 7], [3, 2], [10, 30], [11, 10], [12, 190], [13, 19], [14, 273], [15, 11], [16, 7], [17, 3],
    [20, 45], [21, 5], [22, 2], [23, 148], [24, 66], [25, 66], [26, 28], [27, 28], [30, 2], [31, 6], [32, 2],
    [33, 9], [34, 2], [35, 2], [36, 2], [37, 2], [40, 136], [41, 19], [42, 5], [50, 9], [51, 2], [52, 7],
    [53, 2], [54, 7], [55, 7], [56, 9],
  ];
  assert.equal(L.size, sizes.length);
  for (const [id, n] of sizes) assert.equal(roP6TheaterParamList(L, id).length, n, `list ${id} size`);
  assert.equal(roP6TheaterParamList(L, 99), null);
  const firsts = [
    [1, 1, '순간'],
    [10, 471, '01. Twilight'],
    [11, -1, '모든 효과음'],
    [12, 37, '걷기 일반'],
    [13, 3, '강풍(근처)'],
    [14, 6226, '정은창 기쁨'],
    [15, 100, '100%'],
    [17, 0, '배경음'],
    [30, 1, '암전 적용'],
    [33, 0, '위로'],
    [34, 1, '진동 적용'],
    [50, 2, '좌측 위 (확대시)'],
    [53, 130, '확대 적용'],
    [56, 2, '좌측 위'],
    [20, -1, '없음'],
    [26, -1, '없음'],
    [41, -1, '모든 배경'],
    [42, 0, '기본'],
  ];
  for (const [id, val, txt] of firsts) {
    const e = roP6TheaterParamList(L, id)[0];
    assert.deepEqual([e.value, e.text], [val, txt], `list ${id} first`);
  }
  assert.equal(roP6TheaterParamList(L, 20)[0].imgSet, -1);
  const bg0 = roP6TheaterParamList(L, 40)[0];
  assert.deepEqual(
    [bg0.value, bg0.text, bg0.sub, bg0.imgSet, bg0.imgIdx, bg0.extra1, bg0.lock],
    [407, '서울역 앞', 0, 1871, 0, 0, '[사용 조건]\n에피소드 1 클리어'],
  );
  const l31 = roP6TheaterParamList(L, 31);
  assert.deepEqual(l31.map((e) => e.rgb), [[0, 0, 0], [255, 255, 255], [255, 0, 0], [160, 0, 0], [0, 255, 0], [0, 0, 255]]);
  assert.deepEqual(l31.map((e) => e.value), [0, 1, 2, 3, 4, 5]);
  assert.equal(l31[0].text, '검은색');
  // WithSubType (shared temp vector: inspect each result before the next call).
  {
    const s = roP6TheaterWithSubType(L, 12, 0);
    assert.equal(s.length, 23);
    assert.equal(s[0].value, 37);
  }
  {
    const s = roP6TheaterWithSubType(L, 12, 1);
    assert.equal(s.length, 18);
    assert.deepEqual([s[0].value, s[0].text], [291, '골절']);
  }
  {
    const s = roP6TheaterWithSubType(L, 12, 2);
    assert.equal(s.length, 23);
    assert.deepEqual([s[0].value, s[0].text], [76, '상황 툭탁']);
  }
  {
    const s = roP6TheaterWithSubType(L, 12, -1);
    assert.equal(s.length, 190);
    assert.equal(s, L.get(12));
  }
  {
    const s = roP6TheaterWithSubType(L, 14, 3);
    assert.equal(s.length, 19);
    assert.deepEqual([s[0].value, s[0].text], [6267, '유상일 기쁨']);
  }
  assert.deepEqual(roP6TheaterWithSubType(L, 23, 5).map((e) => e.value), [0, 2, 4, 6, 8, 10]);
  {
    const s = roP6TheaterWithSubType(L, 24, 2);
    assert.deepEqual(s.map((e) => e.value), [0, 1, 2, 3]);
    assert.deepEqual(s.map((e) => e.text), ['넘긴 머리', '은테 안경', '내린 머리', '헝클어짐']);
  }
  assert.deepEqual(roP6TheaterWithSubType(L, 25, 2).map((e) => e.value), [0, 1, 2, 3]);
  assert.equal(roP6TheaterWithSubType(L, 40, 0).length, 3);
  assert.equal(roP6TheaterWithSubType(L, 99, -1), null);
  // Shared temp vector identity and reset across calls on a fresh lists instance.
  const L1 = openLists();
  const t = roP6TheaterWithSubType(L1, 12, 0);
  assert.equal(t.length, 23);
  assert.equal(roP6TheaterWithSubType(L1, 14, 3), t);
  assert.equal(t.length, 19);
  assert.equal(t[0].value, 6267);
  assert.equal(roP6TheaterWithSubType(L1, 27, -1), L1.get(27));
  assert.equal(t.length, 0);
  assert.equal(roP6TheaterWithSubType(L1, 12, 1), t);
  assert.equal(t.length, 18);
  assert.equal(roP6TheaterWithSubType(L1, 99, 5), null);
  assert.equal(t.length, 0);
  const L2 = openLists();
  assert.notEqual(roP6TheaterWithSubType(L2, 12, 0), t);
  // Gates.
  const gBgm1 = buildRoP6TheaterParamLists(tables(), gate({ switchExtra: (k, i) => (k === 2 && i === 0 ? 0 : 1) }));
  assert.equal(gBgm1.get(10).length, 29);
  assert.deepEqual([gBgm1.get(10)[0].value, gBgm1.get(10)[0].text], [472, '02. Vagabond']);
  const gBgmNone = buildRoP6TheaterParamLists(tables(), gate({ switchExtra: () => 0 }));
  assert.deepEqual(gBgmNone.get(10), []);
  const gChar1 = buildRoP6TheaterParamLists(tables(), gate({ switchChar: (c) => (c === 0 ? 0 : 1) }));
  assert.equal(gChar1.get(14).length, 254);
  assert.deepEqual([gChar1.get(14)[0].value, gChar1.get(14)[0].text], [6248, '권현석 기쁨']);
  assert.equal(gChar1.get(26).length, 28);
  const gCharNone = buildRoP6TheaterParamLists(tables(), gate({ switchChar: () => 0 }));
  assert.deepEqual(gCharNone.get(14), []);
  assert.equal(gCharNone.get(26).length, 28);
}));

test('thm schema: picker items follow ParamSelecter __BuildItemList/__GetItemInitailState', () => {
  const L = openLists();
  // BG.
  const bgItems = roP6TheaterPickerItems(L, 40, -1, gate({ epiState: (e) => (e === 0 ? 3 : 1) }));
  assert.equal(bgItems.length, 136);
  assert.equal(bgItems.filter((x) => x.state === 0).length, 39);
  assert.equal(bgItems.filter((x) => x.state === 1).length, 97);
  assert.equal(bgItems.every((x) => x.thumb === true), true);
  const bg414 = bgItems.find((x) => x.entry.value === 414);
  assert.equal(bg414.entry.text, '유흥가');
  assert.equal(bg414.entry.extra1, 2);
  assert.deepEqual(roP6TheaterPickerSelect(bg414), { notice: '[사용 조건]\n에피소드 3 클리어' });
  // Costumes.
  const cosGate = gate({ cosBuyState: (c, part, v) => [2, 1, 0, 7][v] });
  const cosItems = roP6TheaterPickerItems(L, 24, 2, cosGate);
  assert.deepEqual(cosItems.map((x) => x.state), [0, 2, 1, 0]);
  assert.equal(roP6TheaterItemState(24, 2, cosItems[1].entry, cosGate), 2);
  assert.deepEqual(roP6TheaterPickerSelect(cosItems[0]), { close: true, entry: cosItems[0].entry });
  assert.deepEqual(roP6TheaterPickerSelect(cosItems[1]), { buy: true });
  assert.deepEqual(roP6TheaterPickerSelect(cosItems[2]), { notice: '[사용 조건]\n단편극장 3-2 구입' });
  assert.deepEqual(roP6TheaterPickerSelect(cosItems[3]), { close: true, entry: cosItems[3].entry });
  // Characters.
  const chGate = gate({ switchChar: (v) => (v === 0 ? 1 : 0) });
  const c26 = roP6TheaterPickerItems(L, 26, -1, chGate);
  assert.deepEqual(c26.slice(0, 3).map((x) => [x.entry.text, x.state]), [['없음', 0], ['정은창', 0], ['권현석', 1]]);
  const c20 = roP6TheaterPickerItems(L, 20, -1, chGate);
  assert.deepEqual(
    c20.filter((x) => x.state === 1).map((x) => x.entry.value),
    [1, 2, 3, 8, 9, 4, 17, 5, 12, 13, 14, 15, 16, 18, 19, 6, 7, 10, 11, 20, 21, 22, 23, 24, 30, 31],
  );
  assert.deepEqual(
    c20.filter((x) => x.state === 0).map((x) => x.entry.value),
    [-1, 0, 35, 37, 25, 26, 33, 34, 36, 43, 40, 38, 39, 41, 45, 55, 52, 47, 51],
  );
  // Text list.
  const t2 = roP6TheaterPickerItems(L, 2, -1, ROP6_THEATER_GATE_OPEN);
  assert.equal(t2.length, 7);
  assert.equal(t2.every((x) => x.thumb === false), true);
});

test('thm schema: default drafts follow the __SetContentControl tail + state lines', () => {
  const L = openLists();
  assert.equal(createRoP6TheaterDraft(0, { lists: L }), null);
  assert.equal(roP6TheaterDraftComplete(null), false);
  const completeDefaults = [
    [2, [29, ['0', '0', '0', '1']]],
    [3, [37, ['0', '1']]],
    [4, [13, ['1', '6']]],
    [5, [35, ['1', '1', '1']]],
    [6, [36, ['1']]],
    [7, [43, ['1']]],
    [8, [61, ['2', '1', '0']]],
    [9, [60, ['2', '130', '1']]],
    [10, [58, ['2', '0', '1']]],
    [11, [59, ['1']]],
    [12, [14, ['471', '-1', '1', '100']]],
    [13, [16, ['37', '1', '1', '0', '1', '100']]],
    [14, [16, ['3', '0', '0', '0', '1', '100']]],
    [15, [15, ['1', '100']]],
    [16, [20, ['6226', '100']]],
    [17, [21, ['1']]],
    [22, [27, []]],
    [26, [6, []]],
  ];
  for (const [c, want] of completeDefaults) {
    const d = D(L, c);
    assert.equal(roP6TheaterDraftComplete(d), true, `c${c} complete`);
    assert.deepEqual(E(L, d), want, `c${c} default encode`);
  }
  for (const c of [1, 18, 19, 20, 21, 23, 24, 25]) {
    const d = D(L, c);
    assert.equal(roP6TheaterDraftComplete(d), false, `c${c} incomplete`);
    for (const p of d.params) {
      if (p.kind === 1) {
        assert.equal(p.value, -1, `c${c} ${p.key} value`);
        assert.equal(p.entries, null, `c${c} ${p.key} entries`);
        assert.equal(p.invalid, false, `c${c} ${p.key} invalid`);
        assert.equal(p.text, '', `c${c} ${p.key} text`);
      }
    }
  }
  const d4 = D(L, 4);
  assert.deepEqual([d4.params[0].value, d4.params[0].idx, d4.params[0].text], [0, 1, '진동 해제']);
  // Gate variants.
  const gBgm1 = buildRoP6TheaterParamLists(tables(), gate({ switchExtra: (k, i) => (k === 2 && i === 0 ? 0 : 1) }));
  assert.equal(E(gBgm1, D(gBgm1, 12))[1][0], '472');
  const gBgmNone = buildRoP6TheaterParamLists(tables(), gate({ switchExtra: () => 0 }));
  const d12None = D(gBgmNone, 12);
  assert.equal(d12None.params[0].value, -1);
  assert.equal(d12None.params[0].entries, null);
  assert.equal(roP6TheaterDraftComplete(d12None), false);
  const gChar1 = buildRoP6TheaterParamLists(tables(), gate({ switchChar: (c) => (c === 0 ? 0 : 1) }));
  assert.deepEqual(E(gChar1, D(gChar1, 16)), [20, ['6248', '100']]);
});

test('thm schema: encode follows __SetScriptData @0x21a3f4 (native vectors)', () => {
  const L = openLists();
  assert.equal(roP6TheaterAtoi('  -42abc'), -42);
  assert.equal(roP6TheaterAtoi('999999999999'), 2147483647);
  assert.equal(roP6TheaterAtoi('-999999999999'), -2147483648);
  assert.equal(roP6TheaterAtoi(''), 0);
  const vectors = [
    [1, [407, 3], [57, ['407', '3']]],
    [2, [1, 2, 20], [29, ['255', '0', '0', '20']]],
    [2, [0, 5, 6], [30, ['0', '0', '255', '6']]],
    [2, [1, 0, 1], [29, ['0', '0', '0', '1']]],
    [3, [1, 4, 40], [37, ['4', '40']]],
    [3, [0, 8, 70], [38, ['8', '70']]],
    [4, [0, 1], [13, ['1', '6']]],
    [5, [0, 1], [35, ['1', '1', '1']]],
    [6, [0, 1], [36, ['1']]],
    [7, [1, 0], [43, ['0']]],
    [8, [6, 10], [61, ['6', '10', '0']]],
    [9, [2, 130, 20], [60, ['2', '130', '20']]],
    [10, [7, 1, 40], [58, ['7', '1', '40']]],
    [11, [70], [59, ['70']]],
    [12, [471, 100], [14, ['471', '-1', '1', '100']]],
    [12, [-1, 100], [14, ['-1', '-1', '1', '100']]],
    [13, [-1, 37, 50], [16, ['37', '1', '1', '0', '1', '50']]],
    [14, [3, 30], [16, ['3', '0', '0', '0', '1', '30']]],
    [15, [0, 6, 40], [15, ['6', '40']]],
    [15, [1, 10, 50], [17, ['1', '10', '50']]],
    [15, [2, 20, 60], [17, ['0', '20', '60']]],
    [16, [3, 6229], [20, ['6229', '100']]],
    [17, [40], [21, ['40']]],
    [18, [2, 1, 3], [55, ['2', '1', '3']]],
    [19, [5, 2, 1, [6, 1]], [23, ['5', '2', '1', '7']]],
    [19, [5, 2, 2, [4, 0]], [23, ['5', '2', '2', '4']]],
    [20, [5, 2, [8, 1]], [25, ['5', '2', '9']]],
    [20, [0, 1, [0, 0]], [25, ['0', '1', '0']]],
    [21, [7], [24, ['7']]],
    [22, [-1], [27, []]],
    [23, [3, 'Hi,\nthere'], [3, ['3', '-1', 'Hi,\nthere']]],
    [23, [-1, 'x'], [3, ['-1', '-1', 'x']]],
    [24, ['mono', 20, 10], [7, ['mono', '20', '10']]],
    [24, ['a,b', 6, 10], [7, ['a,b', '6', '10']]],
    [25, ['once', 6, 40, 100], [8, ['once', '6', '40', '100']]],
    [26, [-1], [6, []]],
  ];
  for (const [c, vals, want] of vectors) {
    const d = D(L, c);
    vals.forEach((v, k) => {
      const p = d.params[k];
      if (p.list === 60) p.text = v;
      else if (Array.isArray(v)) { [p.value, p.mouth] = v; } else p.value = v;
    });
    assert.deepEqual(E(L, d), want, `c${c} ${JSON.stringify(vals)}`);
  }
  // Setters and AfterChange direct checks.
  const d18 = D(L, 18);
  const c2 = roP6TheaterParamList(L, 26).find((e) => e.value === 2);
  roP6TheaterSetParamEntry(d18.params[0], c2);
  roP6TheaterAfterChange(d18, 0, L);
  assert.equal(d18.params[0].value, 2);
  assert.equal(d18.params[1].sub, 2);
  assert.equal(d18.params[2].sub, 2);
  assert.equal(d18.params[1].invalid, true);
  const d2 = D(L, 2);
  roP6TheaterChangeIndex(d2.params[1], -1);
  assert.equal(d2.params[1].invalid, true);
  assert.equal(encodeRoP6TheaterDraft(d2, L), null);
});

test('thm schema: decode follows SetInitData @0x229f18 and round-trips through encode', () => withStrictOriginalPolicy(() => {
  const L = openLists();
  const roundTrips = [
    S(57, ['407', '3']), S(29, ['255', '0', '0', '20']), S(30, ['0', '0', '255', '6']),
    S(29, ['160', '0', '0', '40']), S(37, ['4', '40']), S(38, ['8', '70']),
    S(13, ['1', '6']), S(13, ['0', '6']), S(35, ['1', '1', '1']), S(36, ['0']), S(43, ['1']),
    S(61, ['6', '10', '0']), S(60, ['2', '130', '20']), S(58, ['7', '1', '40']), S(59, ['70']),
    S(14, ['471', '-1', '1', '100']), S(16, ['37', '1', '1', '0', '1', '50']), S(16, ['3', '0', '0', '0', '1', '30']),
    S(15, ['6', '40']), S(17, ['1', '10', '50']), S(17, ['0', '20', '60']),
    S(20, ['6229', '100']), S(21, ['40']), S(55, ['2', '1', '3']),
    S(23, ['5', '2', '1', '7']), S(25, ['5', '2', '9']), S(24, ['7']), S(27, []),
    S(3, ['7', '-1', 'Hi,{n}there']), S(7, ['mono', '20', '10']), S(8, ['once', '6', '40', '100']), S(6, []),
  ];
  for (const s of roundTrips) {
    const d = decodeRoP6TheaterScript(s, { lists: L });
    assert.equal(roP6TheaterDraftComplete(d), true, `ci ${s.ci} complete`);
    assert.deepEqual(E(L, d), [s.ci, s.params], `ci ${s.ci} round-trip`);
  }
  const d16 = decodeRoP6TheaterScript(S(16, ['37', '1', '1', '0', '1', '50']), { lists: L });
  assert.equal(d16.content, 13);
  assert.equal(d16.params[0].value, -1);
  const d17 = decodeRoP6TheaterScript(S(17, ['0', '20', '60']), { lists: L });
  assert.equal(d17.params[0].value, 2);
  const d23 = decodeRoP6TheaterScript(S(23, ['5', '2', '1', '7']), { lists: L });
  assert.deepEqual([d23.params[3].sub, d23.params[3].value, d23.params[3].mouth], [5, 6, 1]);
  const d20 = decodeRoP6TheaterScript(S(20, ['6229', '100']), { lists: L });
  assert.deepEqual([d20.mode, d20.cat, d20.tab, d20.params[0].value], [8, 4, 4, -1]);
  const d35 = decodeRoP6TheaterScript(S(35, ['0', '5', '7']), { lists: L });
  assert.deepEqual(E(L, d35), [35, ['0', '1', '1']]);
  const d29Bad = decodeRoP6TheaterScript(S(29, ['1', '2', '3', '40']), { lists: L });
  assert.equal(d29Bad.params[1].value, -1);
  assert.equal(d29Bad.params[1].invalid, true);
  assert.equal(roP6TheaterDraftComplete(d29Bad), false);
  assert.equal(decodeRoP6TheaterScript(S(22, ['5']), { lists: L }), null);
  assert.equal(decodeRoP6TheaterScript(S(56, ['1']), { lists: L }), null);
  // Edit-path state line look-back.
  const scripts = [S(13, ['1', '6']), S(13, ['0', '6'])];
  assert.equal(decodeRoP6TheaterScript(scripts[1], { lists: L, scripts, at: 1 }).params[0].value, 1);
  assert.equal(decodeRoP6TheaterScript(scripts[0], { lists: L, scripts, at: 0 }).params[0].value, 0);
}));

test('thm schema: keepLast/state prefill follows __ChangeCurTab @0x2298b8 + GetScriptPrevValue @0x2317dc', () => {
  const L = openLists();
  const sc = [
    S(16, ['291', '1', '1', '0', '1', '100']),
    S(16, ['20', '0', '0', '0', '1', '100']),
    S(3, ['7', '-1', 'a']),
    S(14, ['480', '-1', '1', '70']),
  ];
  assert.deepEqual(roP6TheaterPrevScript(sc, 16, { kind: 1 }), sc[0]);
  assert.deepEqual(roP6TheaterPrevScript(sc, 16, { kind: 0 }), sc[1]);
  assert.deepEqual(roP6TheaterPrevScript(sc, 14), sc[3]);
  assert.equal(roP6TheaterPrevScript(sc, 14, { at: 3 }), null);
  assert.deepEqual(roP6TheaterPrevScript(sc, 14, { at: 3, inclusive: true }), sc[3]);
  assert.equal(roP6TheaterPrevScript(sc, 3, { at: 1, inclusive: true }), null);
  assert.deepEqual(roP6TheaterPrevScript(sc, 16, { at: 1, inclusive: true, kind: 0 }), sc[1]);
  assert.equal(roP6TheaterPrevScript(sc, 16, { at: 1, kind: 0 }), null);
  assert.equal(roP6TheaterPrevScript(sc, 16, { at: 9 }), null);
  // New-command drafts with scripts: sc.
  assert.deepEqual(E(L, D(L, 12, { scripts: sc })), [14, ['480', '-1', '1', '100']]);
  assert.deepEqual(E(L, D(L, 13, { scripts: sc })), [16, ['291', '1', '1', '0', '1', '100']]);
  assert.deepEqual(E(L, D(L, 14, { scripts: sc })), [16, ['20', '0', '0', '0', '1', '100']]);
  assert.equal(D(L, 23, { scripts: sc }).params[0].value, 7);
  const d16 = D(L, 16, { scripts: [...sc, S(20, ['6267', '100'])] });
  assert.equal(d16.params[1].value, 6226);
  assert.equal(d16.params[0].value, -1);
  assert.equal(D(L, 12, { scripts: sc, keepLast: false }).params[0].value, 471);
  // Characters.
  const d19 = D(L, 19, { scripts: [S(23, ['5', '2', '1', '7'])] });
  assert.deepEqual(d19.params.map((p) => p.value), [5, 2, 1, 6]);
  assert.equal(d19.params[3].mouth, 1);
  assert.equal(d19.params[3].sub, 5);
  assert.equal(roP6TheaterDraftComplete(d19), true);
  const d20 = D(L, 20, { scripts: [S(25, ['5', '2', '9'])] });
  assert.equal(d20.params[0].value, 5);
  assert.equal(d20.params[1].value, 2);
  assert.deepEqual([d20.params[2].value, d20.params[2].sub, d20.params[2].invalid], [-1, 5, true]);
  assert.equal(roP6TheaterDraftComplete(d20), false);
  const d18 = D(L, 18, { scripts: [S(55, ['2', '1', '3'])] });
  assert.equal(d18.params[0].value, 2);
  assert.deepEqual([d18.params[1].value, d18.params[1].sub], [-1, 2]);
  assert.deepEqual([d18.params[2].value, d18.params[2].sub], [-1, 2]);
  // State lines.
  const d4a = D(L, 4, { scripts: [S(13, ['1', '6'])] });
  assert.deepEqual([d4a.params[0].value, d4a.params[0].text], [1, '진동 적용']);
  const d4b = D(L, 4, { scripts: [S(3, ['1', '-1', 'x'])] });
  assert.equal(d4b.params[0].value, 0);
  // Direct roP6TheaterSetParam check.
  roP6TheaterSetParam(d4b.params[1], '0', L);
  assert.equal(d4b.params[1].value, 0);
});

test('thm schema: controls follow ListR/LBtn, AfterProc, SubListBtn, CB_ParamSelecterClose, __IsSetValueComplete', () => withStrictOriginalPolicy(() => {
  const L = openLists();
  const strings = buildRoP6TheaterStrings(tables());
  // Arrows.
  const d2 = D(L, 2);
  assert.equal(roP6TheaterStepParam(d2, 0, +1, L), true);
  assert.deepEqual([d2.params[0].idx, d2.params[0].value, d2.params[0].text], [1, 0, '암전 해제']);
  assert.equal(roP6TheaterStepParam(d2, 0, +1, L), true);
  assert.equal(d2.params[0].idx, 0);
  assert.equal(roP6TheaterStepParam(d2, 0, -1, L), true);
  assert.equal(d2.params[0].idx, 1);
  const gBgmNone = buildRoP6TheaterParamLists(tables(), gate({ switchExtra: () => 0 }));
  assert.equal(roP6TheaterStepParam(D(gBgmNone, 12), 0, +1, gBgmNone), false);
  // AfterProc (content 13).
  const d13 = D(L, 13);
  assert.equal(roP6TheaterStepParam(d13, 0, +1, L), true);
  assert.equal(d13.params[0].value, 0);
  assert.deepEqual([d13.params[1].sub, d13.params[1].value, d13.params[1].entries.length], [0, 37, 23]);
  assert.equal(roP6TheaterStepParam(d13, 0, +1, L), true);
  assert.equal(d13.params[0].value, 1);
  assert.deepEqual([d13.params[1].sub, d13.params[1].value, d13.params[1].entries.length], [1, 291, 18]);
  // Picker (content 16) + Shared temp vector (dead voice arrows, run A §1.8.4).
  const L1 = openLists();
  const d16 = D(L1, 16);
  assert.deepEqual(roP6TheaterParamOpen(d16, 0), {
    kind: 'picker', k: 0, list: 27, sub: -1, value: -1, mouth: 0,
    costumeInfo: false, categoryList: 0, mouthToggle: false,
  });
  assert.equal(roP6TheaterParamOpen(d16, 1), null);
  const c3 = roP6TheaterParamList(L1, 27).find((e) => e.value === 3);
  assert.equal(roP6TheaterPickerClose(d16, 0, c3, 0, L1), true);
  assert.equal(d16.params[0].value, 3);
  assert.deepEqual(
    [d16.params[1].sub, d16.params[1].value, d16.params[1].idx, d16.params[1].entries.length],
    [3, 6267, 0, 19],
  );
  assert.deepEqual(E(L1, d16), [20, ['6267', '100']]);
  assert.equal(roP6TheaterPickerClose(d16, 0, null, 0, L1), false);
  // Reopen the character picker: WithSubType(27, -1) empties the shared temp vector under pd1.
  assert.equal(roP6TheaterPickerItems(L1, 27, -1, ROP6_THEATER_GATE_OPEN).length, 28);
  assert.equal(d16.params[1].entries.length, 0);
  assert.equal(roP6TheaterPickerClose(d16, 0, null, 0, L1), false);
  assert.equal(roP6TheaterStepParam(d16, 1, +1, L1), false);
  assert.equal(roP6TheaterStepParam(d16, 1, -1, L1), false);
  assert.deepEqual([d16.params[1].value, d16.params[1].idx], [6267, 0]);
  assert.equal(roP6TheaterDraftComplete(d16), true);
  assert.deepEqual(E(L1, d16), [20, ['6267', '100']]);
  // Pick c3 again: refills the temp vector and voice arrows step again.
  assert.equal(roP6TheaterPickerClose(d16, 0, c3, 0, L1), true);
  assert.equal(d16.params[1].entries.length, 19);
  assert.equal(roP6TheaterStepParam(d16, 1, +1, L1), true);
  assert.deepEqual([d16.params[1].value, d16.params[1].idx], [6268, 1]);
  assert.deepEqual(E(L1, d16), [20, ['6268', '100']]);
  // Characters (content 19).
  const d19 = D(L, 19);
  const ref = roP6TheaterParamOpen(d19, 3);
  assert.deepEqual(ref, { kind: 'refusal', k: 3, key: 'cmd_param_need_base_value_char' });
  assert.equal(roP6TheaterString(strings, ref.key), '인물 항목을 먼저 설정하여 주세요.');
  const ch5 = roP6TheaterParamList(L, 26).find((e) => e.value === 5);
  roP6TheaterPickerClose(d19, 0, ch5, 0, L);
  const openFace = roP6TheaterParamOpen(d19, 3);
  assert.deepEqual(
    [openFace.list, openFace.sub, openFace.mouthToggle],
    [23, 5, true],
  );
  const pos2 = roP6TheaterParamList(L, 21).find((e) => e.value === 2);
  const dir1 = roP6TheaterParamList(L, 22).find((e) => e.value === 1);
  const face6 = roP6TheaterWithSubType(L, 23, 5).find((e) => e.value === 6);
  roP6TheaterPickerClose(d19, 1, pos2, 0, L);
  roP6TheaterPickerClose(d19, 2, dir1, 0, L);
  roP6TheaterPickerClose(d19, 3, face6, 1, L);
  assert.equal(roP6TheaterDraftComplete(d19), true);
  assert.deepEqual(E(L, d19), [23, ['5', '2', '1', '7']]);
  const ch0 = roP6TheaterParamList(L, 26).find((e) => e.value === 0);
  roP6TheaterPickerClose(d19, 0, ch0, 0, L);
  assert.deepEqual([d19.params[3].value, d19.params[3].mouth, d19.params[3].sub], [-1, 0, 0]);
  // Costume (content 18).
  const d18 = D(L, 18);
  const ch2 = roP6TheaterParamList(L, 26).find((e) => e.value === 2);
  roP6TheaterPickerClose(d18, 0, ch2, 0, L);
  assert.deepEqual([d18.params[1].sub, d18.params[1].value, d18.params[2].sub, d18.params[2].value], [2, -1, 2, -1]);
  assert.equal(roP6TheaterParamOpen(d18, 1).costumeInfo, true);
  const head1 = roP6TheaterWithSubType(L, 24, 2).find((e) => e.value === 1);
  const body3 = roP6TheaterWithSubType(L, 25, 2).find((e) => e.value === 3);
  roP6TheaterPickerClose(d18, 1, head1, 0, L);
  roP6TheaterPickerClose(d18, 2, body3, 0, L);
  assert.deepEqual(E(L, d18), [55, ['2', '1', '3']]);
  // Opening other params & completeness.
  assert.equal(roP6TheaterParamOpen(D(L, 1), 0).categoryList, 41);
  const d23 = D(L, 23);
  assert.deepEqual(roP6TheaterParamOpen(d23, 1), { kind: 'text', k: 1, text: '', maxLen: 64, mode: 256 });
  assert.equal(roP6TheaterDraftComplete(d23), false);
  roP6TheaterSetParam(d23.params[1], 'x', L);
  assert.equal(roP6TheaterDraftComplete(d23), true);
  assert.equal(roP6TheaterDraftComplete(D(L, 16)), true);
  assert.equal(roP6TheaterDraftComplete(D(L, 22)), true);
  assert.equal(roP6TheaterDraftComplete(D(L, 26)), true);
  const d24 = D(L, 24);
  roP6TheaterSetParam(d24.params[0], 'mono', L);
  assert.equal(roP6TheaterDraftComplete(d24), false);
  // Hold.
  assert.equal(ROP6_THEATER_PARAM_HOLD_TICKS, 6);
  const h = createRoP6TheaterParamHold();
  h.inside(1, 1);
  for (let i = 1; i <= 6; i += 1) assert.equal(h.tick(), null);
  assert.deepEqual(h.tick(), { k: 1, dir: 1 });
  for (let i = 8; i <= 13; i += 1) assert.equal(h.tick(), null);
  assert.deepEqual(h.tick(), { k: 1, dir: 1 });
  assert.equal(h.upInside(), false);
  h.inside(0, -1);
  assert.equal(h.upInside(), true);
  h.inside(0, 1);
  for (let i = 0; i < 5; i += 1) assert.equal(h.tick(), null);
  h.inside(0, 1);
  h.inside(2, 1); // ignored while k=0 is held
  assert.equal(h.state.k, 0);
  for (let i = 0; i < 6; i += 1) assert.equal(h.tick(), null);
  assert.deepEqual(h.tick(), { k: 0, dir: 1 });
  h.outside();
  assert.equal(h.state.counter, 0);
  h.upOutside();
  assert.equal(h.upInside(), true);
  // Preview.
  assert.deepEqual(ROP6_THEATER_PREVIEW, {
    10: { kind: 0, ch: 0 },
    12: { kind: 1, ch: 1 },
    13: { kind: 1, ch: 0 },
    14: { kind: 2, ch: 0 },
  });
  assert.equal(ROP6_THEATER_PREVIEW[11], undefined);
}));

test('thm schema: text rule follows CheckString @0x221868', () => {
  const rule = buildRoP6TheaterTextRule(tables(), buildRoP6TheaterStrings(tables()));
  assert.equal(rule.max, 64);
  assert.equal(rule.replacement, '**');
  assert.equal(rule.words.length, 5920);
  assert.equal(rule.words[0], '18년');
  assert.equal(roP6TheaterCheckText('18년아', rule), '**아');
  assert.equal(roP6TheaterCheckText('x18놈y18놈', rule), 'x**y**');
  assert.equal(roP6TheaterCheckText('안녕하세요', rule), '안녕하세요');
  assert.equal(roP6TheaterCheckText('hello, world', rule), 'hello, world');
  assert.equal(roP6TheaterCheckText('가'.repeat(70), rule), '가'.repeat(64));
  const emoji = roP6TheaterCheckText('a😀'.repeat(40), rule);
  assert.equal(Array.from(emoji).length, 64);
});

// ---- P6-C37 (P6-B016): category/tab selection, defaults, Confirm payload, overlay

const C54 = {
  BG: [640, 729.5],
  ScreenEff: [111.5, 729.5],
  Camera: [328, 729.5],
  Sound: [537, 729.5],
  Delay: [745, 729.5],
  Char: [953, 729.5],
  Talk: [1170.5, 729.5],
};

function editorScene(seed) {
  const out = freshTheaterWithServer((s) => {
    scene(s, 'ed');
    for (const [ci, p] of seed) s.request('/theater/insertscript', { si: '1', ci: String(ci), p });
  });
  tabTo(out.tm, 'm_pnlBottomBar_Touch_SceneBtn');
  assert.equal(out.tm.tap(1125, 166).intent, 'theater-open-scene');
  assert.equal(out.tm.state.screen, 54);
  return out;
}

const cat54 = (tm, n) => tm.tap(...C54[n]);
const srv = (server) => server.state.scenes[0].scripts.map((r) => [r.ci, r.params]);
/** Run n guest ticks on any screen; returns the concatenated tick events. */
function run(tm, n) { const ev = []; for (let i = 0; i < n; i += 1) { const t = tm.tick(); if (t.events) ev.push(...t.events); } return ev; }
const open54 = (tm, n) => { const r = cat54(tm, n); tm.tick(); return r; }; // open + the 1-pump appear
const pc = (tm, name) => { const r = tm.touchRect(name); assert.ok(r, `${name} live on ${tm.state.screen}`); const c = center(r); return [c.x, c.y]; };
const tab55 = (tm, i) => { const C = roP6TheaterCategory(tm.state.editor.cat); return pc(tm, `m_pnlTabBtnBase${C.tabs}_Touch#${i}`); };

test('thm editor: bar twins follow __ChangeItemEditMode @0x231a3c', () => {
  const cats = [1, 2, 3, 4, 5, 6, 7];
  assert.deepEqual(cats.map((c) => roP6TheaterBarTwinLive(c, 0)), [false, true, true, true, true, true, true]);
  assert.deepEqual(cats.map((c) => roP6TheaterBarTwinLive(c, 1)), [true, false, false, false, false, false, false]);
  assert.deepEqual(cats.map((c) => roP6TheaterBarTwinLive(c, 2)), [false, false, false, false, false, false, false]);
  for (let m = 3; m <= 8; m += 1) {
    assert.deepEqual(
      cats.map((c) => roP6TheaterBarTwinLive(c, m)),
      cats.map((c) => c !== 1 && c !== m - 1),
      `mode ${m}`,
    );
  }
  const { tm, server } = editorScene([]);
  assert.equal(tm.state.itemEditMode, 1);
  for (const n of ['ScreenEff', 'Camera', 'Char', 'Talk']) {
    assert.equal(cat54(tm, n).intent, 'theater-miss', `mode 1 ${n}`);
  }
  // Sound and Delay centres lie inside BG's rect 514..766 while their own twins are hidden.
  for (const n of ['Sound', 'Delay']) {
    const r = cat54(tm, n);
    assert.equal(r.intent, 'theater-script-new');
    assert.equal(r.content, 1);
    assert.equal(tm.tap(640, 141).intent, 'theater-back');
    run(tm, 3);
  }
  const bg = cat54(tm, 'BG');
  assert.equal(bg.intent, 'theater-script-new');
  assert.equal(tm.state.screen, 55);
  assert.equal(tm.state.itemEditMode, 2);
  assert.deepEqual(
    [tm.state.editor.cat, tm.state.editor.tab, tm.state.editor.content, tm.state.editor.complete],
    [1, 0, 1, false],
  );
  assert.equal(tm.touchRect('m_pnlTouch_ConfirmBtn'), null);
  assert.equal(tm.tap(640, 141).intent, 'theater-back');
  run(tm, 3);
  assert.equal(tm.state.screen, 54);
  assert.equal(tm.state.itemEditMode, 1);
  assert.equal(tm.state.editor, null);

  cat54(tm, 'BG');
  tm.tick();
  assert.deepEqual(tm.setDraft(57, ['407', '0']), { content: 1, complete: true });
  assert.deepEqual(tm.touchRect('m_pnlTouch_ConfirmBtn'), { x: 1130, y: 470, w: 150, h: 112 });
  const cf = tapName(tm, 'm_pnlTouch_ConfirmBtn');
  assert.deepEqual(
    { intent: cf.intent, ci: cf.ci, p: cf.p },
    { intent: 'theater-script-confirm', ci: 57, p: '407,0' },
  );
  run(tm, 3);
  assert.equal(tm.state.itemEditMode, 0);
  assert.deepEqual(srv(server), [[57, ['407', '0']]]);

  for (const [n, content] of [['ScreenEff', 2], ['Camera', 8], ['Sound', 12], ['Delay', 17], ['Char', 18], ['Talk', 23]]) {
    const r = cat54(tm, n);
    assert.equal(r.intent, 'theater-script-new');
    assert.equal(r.content, content, `mode 0 ${n}`);
    assert.equal(tm.tap(640, 141).intent, 'theater-back');
    run(tm, 3);
  }
  // BG's centre (640,729.5) opens content 12: BG is hidden and Sound's rect 433..641 is on top.
  const over = cat54(tm, 'BG');
  assert.equal(over.intent, 'theater-script-new');
  assert.equal(over.content, 12);
  assert.equal(tm.tap(640, 141).intent, 'theater-back');
  run(tm, 3);
});

test('thm editor: category defaults and Confirm follow __SetScriptData @0x21a3f4', () => {
  const { tm, server } = editorScene([[57, '407,0']]);
  const completeRows = [
    ['ScreenEff', 29, ['0', '0', '0', '1']],
    ['Camera', 61, ['2', '1', '0']],
    ['Sound', 14, ['471', '-1', '1', '100']],
    ['Delay', 21, ['1']],
  ];
  for (const [n, ci, params] of completeRows) {
    assert.equal(open54(tm, n).intent, 'theater-script-new');
    assert.deepEqual(tm.state.draft, { ci, params });
    assert.equal(tm.state.editor.complete, true);
    assert.equal(tapName(tm, 'm_pnlTouch_ConfirmBtn').intent, 'theater-script-confirm');
    run(tm, 3);
    assert.deepEqual(srv(server).at(-1), [ci, params]);
  }
  for (const [n, ci, params] of [['Char', 55, ['-1', '-1', '-1']], ['Talk', 3, ['-1', '-1', '']]]) {
    assert.equal(open54(tm, n).intent, 'theater-script-new');
    assert.deepEqual(tm.state.draft, { ci, params });
    assert.equal(tm.state.editor.complete, false);
    assert.equal(tm.touchRect('m_pnlTouch_ConfirmBtn'), null);
    assert.equal(tm.tap(640, 141).intent, 'theater-back');
    run(tm, 3);
  }
  assert.equal(srv(server).length, 5);
});

test('thm editor: tab clones follow __InitTabBtn @0x227e78 + OnKeyPress_TabBtnArea @0x229b0c', () => {
  const { tm } = editorScene([[57, '407,0']]);
  const { info, blobs } = loadStaged();
  const link54 = rop6LinkedUiSounds(parseRoP6Form(blobs[54]), blobs[54], info);
  const link55 = rop6LinkedUiSounds(parseRoP6Form(blobs[55]), blobs[55], info);
  const appSrc = fs.readFileSync(path.join(here, '..', 'src', 'packs', 'rop6', 'index.js'), 'utf8');
  const tapStart = appSrc.indexOf('    const rop6TmTap = ');
  const tapEnd = appSrc.indexOf('\n    const rop6TmPaint', tapStart);
  assert.ok(tapStart > 0 && tapEnd > tapStart);
  const played = [];
  const hostTap = Function('scope', `with (scope) { ${appSrc.slice(tapStart, tapEnd)}\nreturn rop6TmTap; }`)({
    rop6HubScreen: { kind: 'theater', screen: tm },
    rop6UiSound: (name) => { if (name) played.push(name); },
    rop6UiSoundLinked: (formIndex, elName) => {
      const m = formIndex === 53 ? link54 : formIndex === 54 ? link55 : null;
      const snd = m ? m.get(elName) : null;
      if (snd) played.push(snd);
    },
    rop6TmPersist: () => {},
    rop6MaybeHandleTheaterImport: () => false,
    parseRoP6TheaterBundle: () => null,
    importIntoRoP6TheaterState: () => ({}),
    canvas: { dataset: {} },
    rop6HubBack: () => {},
    rop6TheaterSoundAction: () => null,
    play: null,
    rop6ThmAfterTap: () => {},
  });
  cat54(tm, 'Camera');
  assert.deepEqual(tm.touchRect('m_pnlTabBtnBase4_Touch'), { x: -2, y: 287, w: 322, h: 89 });
  assert.deepEqual(tm.touchRect('m_pnlTabBtnBase4_Touch#1'), { x: 320, y: 287, w: 322, h: 89 });
  assert.deepEqual(tm.touchRect('m_pnlTabBtnBase4_Touch#3'), { x: 964, y: 287, w: 322, h: 89 });
  assert.equal(tm.touchRect('m_pnlTabBtnBase5_Touch'), null);
  assert.equal(hostTap(481, 331).intent, 'theater-tab55-wait');
  assert.deepEqual(played, []);
  assert.equal(tm.state.editor.content, 8);
  tm.tick();
  assert.deepEqual(
    hostTap(481, 331),
    { hit: 'm_pnlTabBtnBase4_Touch', intent: 'theater-tab55', tab: 1, content: 9, sound: 'theater_param_edit_tab_click' },
  );
  assert.deepEqual(played, ['theater_param_edit_tab_click']);
  assert.deepEqual(tm.state.draft, { ci: 60, params: ['2', '130', '1'] });
  assert.equal(hostTap(803, 331).content, 10);
  assert.deepEqual(tm.state.draft, { ci: 58, params: ['2', '0', '1'] });
  assert.equal(hostTap(1125, 331).content, 11);
  assert.deepEqual(tm.state.draft, { ci: 59, params: ['1'] });
  assert.equal(hostTap(159, 331).content, 8);
  assert.deepEqual(tm.state.draft, { ci: 61, params: ['2', '1', '0'] });
  assert.deepEqual(played, Array(4).fill('theater_param_edit_tab_click'));
  assert.equal(hostTap(159, 331).intent, 'theater-tab55-same');
  assert.equal(played.length, 4);
  tm.tap(640, 141);
  run(tm, 3);
  cat54(tm, 'Delay');
  tm.tick();
  assert.equal(hostTap(640, 331).intent, 'theater-back');
  assert.equal(played.length, 4);
  run(tm, 3);
  assert.equal(tm.state.screen, 54);
  cat54(tm, 'ScreenEff');
  assert.deepEqual(tm.touchRect('m_pnlTabBtnBase6_Touch#5'), { x: 1068, y: 287, w: 214, h: 89 });

  const audStart = appSrc.indexOf('    const rop6TmAudio = ');
  const audEnd = appSrc.indexOf('\n    const rop6TmEnter', audStart);
  assert.ok(audStart > 0 && audEnd > audStart);
  const audioOps = [];
  const hostTapAudio = Function(
    'scope',
    `with (scope) { ${appSrc.slice(audStart, audEnd)}\n${appSrc.slice(tapStart, tapEnd)}\nreturn rop6TmTap; }`,
  )({
    rop6HubScreen: { kind: 'theater', screen: tm },
    rop6UiSound: () => {},
    rop6UiSoundLinked: () => {},
    rop6TmPersist: () => {},
    rop6MaybeHandleTheaterImport: () => false,
    parseRoP6TheaterBundle: () => null,
    importIntoRoP6TheaterState: () => ({}),
    canvas: { dataset: {} },
    rop6HubBack: () => {},
    rop6TheaterSoundAction: () => null,
    play: {
      audio: {
        stopChannel: (bus, slot) => audioOps.push({ op: 'stop', bus, slot }),
        chPlaySound: (bus, slot, id, loop) => audioOps.push({ op: 'play', bus, slot, id, loop }),
      },
    },
    rop6ThmAfterTap: () => {},
  });
  tm.back();
  open54(tm, 'Sound');
  const play1 = pc(tm, 'm_pnlTypeA_Touch_Line1_PlayBtn');
  hostTapAudio(...play1);
  assert.deepEqual(audioOps, [{ op: 'play', bus: 0, slot: 0, id: 471, loop: 1 }]);
  hostTapAudio(...play1);
  assert.deepEqual(audioOps, [
    { op: 'play', bus: 0, slot: 0, id: 471, loop: 1 },
    { op: 'stop', bus: 0, slot: 0 },
    { op: 'play', bus: 0, slot: 0, id: 482, loop: -1 },
  ]);
});

test('thm editor: keepLast and the look-back row follow __ChangeCurTab @0x2298b8 / [0x318]', () => {
  {
    const { tm } = editorScene([[57, '407,0'], [14, '480,-1,1,70']]);
    cat54(tm, 'Sound');
    assert.deepEqual(tm.state.draft, { ci: 14, params: ['480', '-1', '1', '100'] });
  }
  {
    const { tm, server } = editorScene([[57, '407,0'], [13, '1,6'], [13, '0,6']]);
    assert.equal(tm.tap(1105, 389).intent, 'theater-script-edit');
    assert.equal(tm.state.itemEditMode, 3);
    assert.deepEqual(
      [tm.state.editor.cat, tm.state.editor.tab, tm.state.editor.content, tm.state.editor.at],
      [2, 2, 4, 2],
    );
    assert.equal(tm.state.editor.draft.params[0].value, 1);
    assert.equal(tm.state.editor.draft.params[0].text, '진동 적용');
    assert.deepEqual(tm.state.draft, { ci: 13, params: ['0', '6'] });
    assert.equal(tm.state.selScript, 3);
    tm.tick();
    assert.equal(tm.tap(747, 331).content, 5);
    assert.equal(tm.tap(533, 331).content, 4);
    assert.equal(tm.state.editor.draft.params[0].value, 1);
    assert.equal(cat54(tm, 'Camera').content, 8);
    assert.equal(tm.state.editor.at, null);
    assert.equal(tm.state.selScript, 3);
    assert.equal(tm.state.itemEditMode, 4);
    assert.equal(cat54(tm, 'ScreenEff').content, 2);
    assert.equal(tm.tap(533, 331).content, 4);
    assert.equal(tm.state.editor.draft.params[0].value, 0);
    assert.equal(tm.state.editor.draft.params[0].text, '진동 해제');
    assert.deepEqual(tm.state.draft, { ci: 13, params: ['1', '6'] });
    assert.equal(tapName(tm, 'm_pnlTouch_ConfirmBtn').intent, 'theater-script-confirm');
    run(tm, 3);
    assert.deepEqual(srv(server)[2], [13, ['1', '6']]);
    assert.equal(tm.state.selScript, -1);
    assert.equal(tm.state.itemEditMode, 0);
    assert.equal(srv(server).length, 3);
  }
});

test('thm editor: row Edit routes through __GetItemEditMode @0x23499c', () => withStrictOriginalPolicy(() => {
  {
    const { tm, server } = editorScene([[57, '407,0'], [20, '6229,100']]);
    assert.equal(tm.tap(1105, 301).intent, 'theater-script-edit');
    tm.tick();
    assert.equal(tm.state.itemEditMode, 8);
    assert.deepEqual([tm.state.editor.cat, tm.state.editor.tab, tm.state.editor.content], [4, 4, 16]);
    assert.deepEqual(tm.state.draft, { ci: 20, params: ['6229', '100'] });
    const r = cat54(tm, 'Talk');
    assert.equal(r.intent, 'theater-miss');
    assert.equal(r.form, 54);
    assert.equal(cat54(tm, 'Sound').content, 12);
    assert.equal(tm.state.selScript, 2);
    assert.equal(tapName(tm, 'm_pnlTouch_ConfirmBtn').intent, 'theater-script-confirm');
    run(tm, 3);
    assert.deepEqual(srv(server)[1], [14, ['471', '-1', '1', '100']]);
    assert.equal(tm.state.itemEditMode, 0);
  }
  {
    const { tm } = editorScene([[57, '407,0'], [22, '1']]);
    assert.equal(tm.tap(1105, 301).intent, 'theater-script-noedit');
    assert.equal(tm.state.screen, 54);
    assert.equal(tm.state.itemEditMode, 0);
    assert.equal(cat54(tm, 'Sound').intent, 'theater-script-new');
    assert.equal(tm.state.selScript, -1);
  }
}));

test('thm editor: the editor overlays 54 (SceneEditer::HitTestImpl @0x230af4)', () => {
  const { tm } = editorScene([[57, '407,0']]);
  open54(tm, 'Sound');
  assert.deepEqual(tm.touchRect('m_pnlTouch_CancelArea'), { x: 0, y: 0, w: 1280, h: 283 });
  assert.deepEqual(tm.touchRect('m_pnlTouch_HelpBtn'), { x: 1185, y: 393, w: 95, h: 73 });
  assert.deepEqual(tm.touchRect('m_pnlTouch_ConfirmBtn'), { x: 1130, y: 470, w: 150, h: 112 });
  assert.deepEqual(tm.touchRect('m_pnlTypeA_Touch_Line1_LBtn'), { x: 224, y: 493, w: 374, h: 74 });
  assert.deepEqual(tm.touchRect('m_pnlTypeA_Touch_Line1_PlayBtn'), { x: 980, y: 483, w: 150, h: 93 });
  assert.deepEqual(tm.touchRect('m_pnlTypeA_Touch_Line2_LBtn'), { x: 224, y: 581, w: 374, h: 74 });
  assert.equal(tm.touchRect('m_pnlTypeA_Touch_Line0_LBtn'), null);

  assert.deepEqual(tm.tap(1100, 640), { hit: null, intent: 'theater-miss' });
  assert.equal(tm.tap(745, 692).intent, 'theater-miss');
  assert.equal(tm.state.editor.content, 12);
  const d = tm.tap(745, 729.5);
  assert.equal(d.intent, 'theater-script-new');
  assert.equal(d.form, 54);
  assert.equal(d.content, 17);
  assert.equal(tm.state.screen, 55);
  const g = tm.tap(640, 284);
  assert.equal(g.intent, 'theater-miss');
  assert.equal(g.form, 54);
  const p = tapName(tm, 'm_pnlTypeA_Touch_Line1_LBtn');
  assert.deepEqual(
    p,
    { hit: 'm_pnlTypeA_Touch_Line1_LBtn', intent: 'theater-param-step', k: 0, dir: -1, value: 100, text: '최대한 길게' },
  );
  assert.deepEqual(tm.state.draft, { ci: 21, params: ['100'] });
  assert.equal(tapName(tm, 'm_pnlTouch_HelpBtn').intent, 'theater-help');
  assert.equal(tm.tap(640, 141).intent, 'theater-back');
  run(tm, 3);
  assert.deepEqual(tm.setDraft(3, []), { refusal: 'theater-editor-closed' });
});

test('thm editor: wire p escapes and ingest decodes (GetNetworkSendScpData @0x20f8a0 / DecodeParam @0x20f6b0)', () => {
  const { tm, server } = editorScene([[57, '407,0']]);
  open54(tm, 'Talk');
  assert.deepEqual(tm.setDraft(3, ['1', '-1', 'a,b']), { content: 23, complete: true });
  const r = tapName(tm, 'm_pnlTouch_ConfirmBtn');
  assert.equal(r.p, '1,-1,a{c}b');
  run(tm, 3);
  assert.deepEqual(srv(server)[1], [3, ['1', '-1', 'a{c}b']]);
  assert.deepEqual(tm.state.scripts[1].param, ['1', '-1', 'a,b']);
  tm.back();
  assert.equal(tm.state.screen, 44);
  tm.tap(1125, 166);
  assert.equal(tm.state.screen, 54);
  assert.deepEqual(tm.state.scripts[1].param, ['1', '-1', 'a,b']);
  assert.equal(tapName(tm, 'm_pnlTouch_TestPlayBtn').intent, 'theater-play-start');
  assert.deepEqual(tm.state.playing.scenes[0].scripts[1].params, ['1', '-1', 'a,b']);
});

test('thm editor: an insert scrolls the new row first (NetCB_AddScript SetFirstItem(n-1) @0x23480c)', () => {
  const { tm, server } = editorScene([[57, '407,0'], ...Array.from({ length: 6 }, () => [61, '2,1,0'])]);
  assert.equal(tm.listView().value, 0);
  open54(tm, 'Camera');
  assert.equal(tapName(tm, 'm_pnlTouch_ConfirmBtn').intent, 'theater-script-confirm');
  run(tm, 3);
  const v = tm.listView();
  assert.deepEqual([v.value, v.first, v.last, v.offset], [471, 5, 10, -31]);
  assert.equal(tm.state.itemEditMode, 0);
  assert.equal(srv(server).length, 8);
  const c = createRoP6TheaterContainer({ viewport: 574 });
  c.setSizes([...Array.from({ length: 9 }, () => 88), 85, 168]);
  c.setFirstItem(8);
  assert.equal(c.state.value, 471);
});

test('thm editor: the slot guard and missing tables refuse (@0x2355a8-0x2355bc)', () => {
  const { tm } = editorScene([[57, '407,0']]);
  tm.state.scriptSlots.count = tm.state.scriptSlots.max;
  const r = cat54(tm, 'Sound');
  assert.deepEqual(
    { intent: r.intent, notice: r.notice },
    { intent: 'theater-no-slot', notice: '사용 가능한 슬롯이 없습니다.' },
  );
  assert.equal(tm.state.screen, 54);
  assert.equal(tm.state.editor, null);
  assert.equal(tm.state.itemEditMode, 0);

  const { tm: tmNoTab } = freshTheaterWithServer((s) => scene(s, 'ed'), { tables: null, gate: null });
  tabTo(tmNoTab, 'm_pnlBottomBar_Touch_SceneBtn');
  tmNoTab.tap(1125, 166);
  assert.equal(cat54(tmNoTab, 'BG').intent, 'theater-editor-no-tables');
  assert.equal(tmNoTab.state.screen, 54);
  assert.throws(() => mountFresh({ gate: null }), /gate required/);
});

test('thm list: 54 selection mode follows __TouchProcItem_EditMode @0x234af0 / __ProcAllSlot_Select @0x2357ec', () => {
  const { tm, server } = freshTheaterWithServer((s) => {
    scene(s, 'sc');
    for (const ci of ['57', '3', '14']) s.request('/theater/insertscript', { si: '1', ci, p: '' });
  });
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  tm.tap(1125, 166);
  assert.equal(tm.state.screen, 54);
  assert.equal(tm.tap(1224, 39).intent, 'theater-edit-on');
  // Header/BG rows have no select twin (B011 H2 + no-fallback twinsFor).
  assert.equal(tm.tap(1056, 213).intent, 'theater-miss');
  assert.equal(tm.tap(1100, 213).intent, 'theater-miss');
  assert.deepEqual([...tm.state.editSel], []);
  // SelAll toggles selectable rows (scripts.slice(1), 1-based ri [2, 3]).
  assert.equal(tm.tap(1215, 721).intent, 'theater-selall');
  assert.deepEqual([...tm.state.editSel], [2, 3]);
  assert.equal(tm.tap(1215, 721).intent, 'theater-selall');
  assert.deepEqual([...tm.state.editSel], []);
  // Delete filters to selectable rows: row 0 (BG, ri 1) is kept, ri 3 is removed.
  tm.state.editSel = new Set([1, 3]);
  assert.equal(tm.tap(87, 721).intent, 'theater-delete');
  assert.deepEqual(server.state.scenes[0].scripts.map((r) => r.ri), [1, 2]);
});

test('thm list: the top bar follows __ChangeMode (43/44/48/54)', () => {
  const { tm } = freshTheaterWithServer((s) => {
    story(s, 'st');
    for (let i = 0; i < 3; i += 1) scene(s, `s${i}`);
    s.request('/theater/insertStoryScene', { si: '1', qry: '1' });
    s.request('/theater/insertscript', { si: '1', ci: '3', p: '' });
  });
  const check = (id, helpKey) => {
    assert.equal(tm.state.screen, id);
    // Normal mode: Help is hidden.
    assert.equal(tm.tap(1113, 37).intent, 'theater-miss', `${id} normal Help hidden`);
    assert.equal(tm.tap(1224, 39).intent, 'theater-edit-on', `${id} Edit on`);
    assert.equal(tm.state.editMode, true);
    const h = tm.tap(1113, 37);
    if (helpKey) {
      assert.equal(h.intent, 'theater-help', `${id} Help intent`);
      assert.equal(h.key, helpKey, `${id} Help key`);
      assert.ok(h.url && h.url.startsWith('http://blog.naver.com/projectmyst/'), `${id} Help url`);
      if (id === 43) assert.equal(h.url, 'http://blog.naver.com/projectmyst/220288134836');
    } else {
      assert.equal(h.intent, 'theater-noop', `${id} Help noop`);
    }
    // Cancel in edit mode leaves edit mode without leaving the screen.
    const c = tm.tap(38, 39);
    assert.equal(c.intent, 'theater-edit-cancel', `${id} Cancel in edit mode`);
    assert.equal(tm.state.editMode, false);
    assert.equal(tm.state.editSel.size, 0);
    assert.equal(tm.state.screen, id);
  };
  check(43, 'help_url_story_edit_mode');
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  check(44, 'help_url_scene_edit_mode');
  tabTo(tm, 'm_pnlBottomBar_Touch_StartBtn');
  assert.equal(tm.tap(1125, 166).intent, 'theater-open-story');
  check(48, null);
  assert.equal(tm.tap(1125, 250).intent, 'theater-open-scene');
  check(54, 'help_url_scene_create_edit_mode');
  assert.equal(tm.tap(38, 39).intent, 'theater-back', '54 normal Cancel');
  assert.equal(tm.state.screen, 48);
  assert.equal(tm.tap(38, 39).intent, 'theater-back', '48 normal Cancel');
  assert.equal(tm.state.screen, 43);
  tabTo(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  assert.equal(tm.tap(38, 39).intent, 'theater-back', '44 normal Cancel');
  tm.enter();
  assert.equal(tm.tap(38, 39).intent, 'theater-exit', '43 normal Cancel');
  assert.equal(tm.state.screen, 0);
});

// ---- P6-C37 (P6-B018): parameter controls, the ParamSelecter (56), input timing

test('thm editor: appear/close lengths equal the shipped sprite data', () => {
  const { blobs } = loadStaged();
  const spriteDir = path.join(here, '..', 'public', 'assets6', 'blobs', 'sprite.png');
  const lenOf = (form, off, state) => {
    const slot = roP6SpriteSlots7(blobs[form], off)[state];
    const bytes = new Uint8Array(fs.readFileSync(path.join(spriteDir, `1_${slot.set}.bin`)));
    const parsed = parseRoP6SpriteSet(bytes, slot.set);
    return parsed.spriteDatas[slot.data].cuts.reduce((a, c) => a + (Number.isInteger(c.duration) ? c.duration : 0) + 1, 0);
  };
  assert.equal(lenOf(55, 84, 2), ROP6_THEATER_EDITOR_ANIM.close);
  for (const off of [1512, 1680, 1876, 2008, 2536, 2668, 3164, 3296, 4296, 4560, 4824, 5088, 5352, 5616, 6392, 6656, 6804, 6952, 7216, 7480, 7744, 7876]) {
    assert.equal(lenOf(55, off, 0), ROP6_THEATER_EDITOR_ANIM.appear, `55 @${off}`);
  }
  assert.equal(lenOf(56, 124, 2), ROP6_THEATER_PICKER_ANIM.close);
  for (const off of [208, 292, 376]) {
    assert.equal(lenOf(56, off, 0), ROP6_THEATER_PICKER_ANIM.appear, `56 @${off} appear`);
    assert.equal(lenOf(56, off, 2), ROP6_THEATER_PICKER_ANIM.hide, `56 @${off} hide`);
  }
  const df1 = roP6DeltaFrame(0, 100, 1);
  assert.equal(roP6DeltaFrameUpdate(df1), 100);
  const df2 = roP6DeltaFrame(100, 0, 2);
  assert.equal(roP6DeltaFrameUpdate(df2), 50);
  assert.equal(roP6DeltaFrameUpdate(df2), 0);
  assert.equal(roP6DeltaFrameUpdate(df2), 0);
});

test('thm editor: appear gate, Cancel on DOWN and the 3-pump close (ShowUpdated @0x229468 / OnSpriteEnd_CheckClose @0x228b5c)', () => {
  const { tm, server } = editorScene([[57, '407,0']]);
  cat54(tm, 'Sound');
  assert.equal(tm.touchRect('m_pnlTouch_HelpBtn'), null);
  assert.equal(tm.touchRect('m_pnlTouch_ConfirmBtn'), null);
  assert.equal(tm.touchRect('m_pnlTypeA_Touch_Line1_LBtn'), null);
  assert.deepEqual(tm.touchRect('m_pnlTypeA_Touch_Line1_PlayBtn'), { x: 980, y: 483, w: 150, h: 93 });
  assert.deepEqual(tm.touchRect('m_pnlTouch_CancelArea'), { x: 0, y: 0, w: 1280, h: 283 });
  assert.deepEqual(tm.touchDown(640, 141), { hit: 'm_pnlTouch_CancelArea', intent: 'theater-back' });
  assert.equal(tm.state.editor.closing.ticks, 3);
  assert.equal(tm.touchUp(640, 141).intent, 'theater-release');
  run(tm, 2);
  assert.equal(tm.state.screen, 55);
  assert.equal(tm.state.editor.alpha, 0);
  assert.equal(tm.touchRect('m_pnlTypeA_Touch_Line1_LBtn'), null);
  assert.deepEqual(run(tm, 1), [{ ev: 'editor-closed', intent: 'theater-editor-cancelled' }]);
  assert.equal(tm.state.screen, 54);
  assert.equal(tm.state.editor, null);
  assert.equal(tm.state.itemEditMode, 0);

  open54(tm, 'Delay');
  const cf = tapName(tm, 'm_pnlTouch_ConfirmBtn');
  assert.equal(cf.intent, 'theater-script-confirm');
  assert.equal(cf.p, '1');
  assert.equal(tm.tap(640, 141).intent, 'theater-back');
  assert.deepEqual(run(tm, 3), [{ ev: 'editor-closed', intent: 'theater-editor-cancelled' }]);
  assert.equal(srv(server).length, 1);

  open54(tm, 'Delay');
  assert.equal(tapName(tm, 'm_pnlTouch_ConfirmBtn').intent, 'theater-script-confirm');
  run(tm, 2);
  assert.equal(srv(server).length, 1);
  assert.deepEqual(run(tm, 1), [{ ev: 'editor-closed', intent: 'theater-script-sent', ci: 21, p: '1' }]);
  assert.equal(srv(server).length, 2);
});

test('thm editor: arrows step and wrap (ListR/LBtn @0x229760/@0x2297c8)', () => {
  const { tm } = editorScene([[57, '407,0']]);
  open54(tm, 'Sound');
  const r1 = tapName(tm, 'm_pnlTypeA_Touch_Line1_RBtn');
  assert.deepEqual(
    r1,
    { hit: 'm_pnlTypeA_Touch_Line1_RBtn', intent: 'theater-param-step', k: 0, dir: 1, value: 472, text: '02. Vagabond' },
  );
  assert.deepEqual(tm.state.draft, { ci: 14, params: ['472', '-1', '1', '100'] });
  tapName(tm, 'm_pnlTypeA_Touch_Line1_LBtn');
  const l2 = tapName(tm, 'm_pnlTypeA_Touch_Line1_LBtn');
  assert.equal(l2.value, 510);
  assert.deepEqual(tm.state.draft, { ci: 14, params: ['510', '-1', '1', '100'] });
  const r2 = tapName(tm, 'm_pnlTypeA_Touch_Line2_RBtn');
  assert.equal(r2.k, 1);
  assert.equal(r2.value, 0);
  assert.deepEqual(tm.state.draft, { ci: 14, params: ['510', '-1', '1', '0'] });
});

test('thm editor: hold repeat follows OnKeyPress_CmdParam_ListBtn @0x228e24 + ProcessTick @0x22985c', () => withStrictOriginalPolicy(() => {
  const { tm } = editorScene([[57, '407,0']]);
  open54(tm, 'Sound');
  const R = pc(tm, 'm_pnlTypeA_Touch_Line1_RBtn');
  assert.deepEqual(tm.touchDown(...R), { hit: 'm_pnlTypeA_Touch_Line1_RBtn', intent: 'theater-param-hold', k: 0, dir: 1 });
  assert.deepEqual(run(tm, 6), []);
  assert.equal(tm.state.editor.draft.params[0].value, 471);
  assert.deepEqual(run(tm, 1), [{ ev: 'param-step', k: 0, dir: 1, value: 472 }]);
  assert.deepEqual(run(tm, 6), []);
  assert.deepEqual(run(tm, 1), [{ ev: 'param-step', k: 0, dir: 1, value: 473 }]);
  assert.deepEqual(tm.touchUp(...R), { hit: 'm_pnlTypeA_Touch_Line1_RBtn', intent: 'theater-param-consumed', k: 0, dir: 1 });
  assert.equal(tm.state.editor.draft.params[0].value, 473);
  assert.equal(tm.tap(...R).value, 474);
  tm.touchDown(...R);
  run(tm, 3);
  const s5 = tm.touchUp(...R);
  assert.equal(s5.intent, 'theater-param-step');
  assert.equal(s5.value, 475);
  tm.touchDown(...R);
  run(tm, 5);
  tm.touchMove(788, 300);
  assert.deepEqual(run(tm, 6), []);
  assert.deepEqual(run(tm, 1), [{ ev: 'param-step', k: 0, dir: 1, value: 476 }]);
  assert.equal(tm.touchUp(788, 300).intent, 'theater-release');
  assert.equal(tm.state.editor.draft.params[0].value, 476);
  assert.deepEqual(run(tm, 10), []);
}));

test('thm editor: preview follows CheckBtn @0x2291a0 / __ChangePlaySoundState @0x229030', () => {
  const { tm } = editorScene([[57, '407,0']]);
  open54(tm, 'Sound');
  const play1 = pc(tm, 'm_pnlTypeA_Touch_Line1_PlayBtn');
  const resumeBgm = [{ op: 'stop', bus: 0, slot: 0 }, { op: 'play', bus: 0, slot: 0, id: 482, loop: -1 }];
  assert.deepEqual(
    tm.tap(...play1),
    {
      hit: 'm_pnlTypeA_Touch_Line1_PlayBtn', intent: 'theater-param-preview', k: 0, playing: true,
      audio: [{ op: 'play', bus: 0, slot: 0, id: 471, loop: 1 }],
    },
  );
  assert.deepEqual(tm.state.scriptEditer.play, { list: 10, k: 0 });
  assert.deepEqual(
    tm.tap(...play1),
    { hit: 'm_pnlTypeA_Touch_Line1_PlayBtn', intent: 'theater-param-preview', k: 0, playing: false, audio: resumeBgm },
  );
  assert.equal(tm.state.scriptEditer.play, null);
  assert.equal(tm.tap(...play1).playing, true);
  const stp = tapName(tm, 'm_pnlTypeA_Touch_Line1_RBtn');
  assert.equal(stp.value, 472);
  assert.deepEqual(stp.audio, resumeBgm);
  assert.equal(tm.tap(...play1).playing, true);
  const tb = tm.tap(...tab55(tm, 1));
  assert.deepEqual(
    tb,
    { hit: 'm_pnlTabBtnBase5_Touch', intent: 'theater-tab55', tab: 1, content: 13, sound: 'theater_param_edit_tab_click', audio: resumeBgm },
  );
  const pSe1 = tapName(tm, 'm_pnlTypeA_Touch_Line1_PlayBtn');
  assert.deepEqual(pSe1.audio, [{ op: 'play', bus: 1, slot: 1, id: 37, loop: 1 }]);
  const pSe2 = tapName(tm, 'm_pnlTypeA_Touch_Line1_PlayBtn');
  assert.deepEqual(pSe2.audio, [{ op: 'stop', bus: 1, slot: 1 }]);
  assert.equal(tapName(tm, 'm_pnlTypeA_Touch_Line1_PlayBtn').playing, true);
  const can = tm.tap(640, 141);
  assert.equal(can.intent, 'theater-back');
  assert.deepEqual(can.audio, [{ op: 'stop', bus: 1, slot: 1 }]);
  run(tm, 3);
  open54(tm, 'Sound');
  assert.equal(tm.tap(...play1).playing, true);
  assert.deepEqual(tm.previewEnded(12), { resumed: false });
  assert.deepEqual(tm.previewEnded(10), { resumed: true, audio: [{ op: 'play', bus: 0, slot: 0, id: 482, loop: -1 }] });
  assert.equal(tm.state.scriptEditer.play, null);
});

test('thm editor: text follows TextField @0x228fb0 / TF_onDismiss @0x229564', () => {
  const { tm, server } = editorScene([[57, '407,0']]);
  open54(tm, 'Talk');
  const txtPt = pc(tm, 'm_pnlTypeC_Touch_Line1_Btn');
  assert.deepEqual(
    tm.tap(...txtPt),
    { hit: 'm_pnlTypeC_Touch_Line1_Btn', intent: 'theater-param-text', k: 1, text: '', maxLen: 64, mode: 256 },
  );
  assert.deepEqual(tm.tap(...txtPt), { hit: 'm_pnlTypeC_Touch_Line1_Btn', intent: 'theater-param-text-busy', k: 1 });
  assert.deepEqual(tm.paramText('a,b\nc'), { changed: true, k: 1, text: 'a,b\nc', complete: true });
  assert.deepEqual(tm.state.draft, { ci: 3, params: ['-1', '-1', 'a,b\nc'] });
  assert.equal(tm.tap(...txtPt).text, 'a,b\nc');
  assert.deepEqual(tm.paramText('x', false), { changed: false });
  assert.equal(tm.state.editor.draft.params[1].text, 'a,b\nc');
  tm.tap(...txtPt);
  assert.equal(tm.paramText('a18년b').text, 'a**b');
  tm.tap(...txtPt);
  const cut = tm.paramText('가'.repeat(70)).text;
  assert.equal(Array.from(cut).length, 64);
  tm.tap(...txtPt);
  tm.paramText('a,b\nc');
  const r = tapName(tm, 'm_pnlTouch_ConfirmBtn');
  assert.equal(r.p, '-1,-1,a{c}b{n}c');
  run(tm, 3);
  assert.deepEqual(srv(server)[1], [3, ['-1', '-1', 'a{c}b{n}c']]);
});

test('thm picker: BG is authored by touch (SubListBtn @0x228edc -> ParamSelecter -> CB_ParamSelecterClose @0x2296e0)', () => {
  const { tm, server } = editorScene([]);
  open54(tm, 'BG');
  assert.deepEqual(
    tm.tap(...pc(tm, 'm_pnlTypeB_Touch_Line0_Btn')),
    { hit: 'm_pnlTypeB_Touch_Line0_Btn', intent: 'theater-pick-open', k: 0, list: 40, sub: -1, items: 136, cats: 19 },
  );
  assert.equal(tm.state.screen, 56);
  assert.equal(tm.touchRect('m_pnlTouch_ThumbnailArea'), null);
  assert.deepEqual(tm.tap(166, 622), { hit: null, intent: 'theater-pick-wait' });
  tm.tick();
  assert.deepEqual(
    [...cellMap(tm).keys()].sort(),
    ['m_pnlTouch_CategoryBtn', 'm_pnlTouch_CloseArea', 'm_pnlTouch_CloseBtn', 'm_pnlTouch_ThumbnailArea'],
  );
  assert.deepEqual(tm.touchRect('m_pnlTouch_ThumbnailArea'), { x: 103, y: 551, w: 126, h: 143 });
  tm.tick();
  assert.deepEqual(
    [...cellMap(tm).keys()].sort(),
    ['m_pnlTouch_CategoryBtn', 'm_pnlTouch_CloseArea', 'm_pnlTouch_CloseBtn', 'm_pnlTouch_RightBtn', 'm_pnlTouch_ThumbnailArea'],
  );
  assert.deepEqual(tm.touchRect('m_pnlTouch_RightBtn'), { x: 1188, y: 543, w: 92, h: 181 });
  assert.equal(tm.touchRect('m_pnlTouch_LeftBtn'), null);
  assert.deepEqual(
    tm.tap(166, 622),
    {
      hit: 'm_pnlTouch_ThumbnailArea', intent: 'theater-pick-select', index: 0, value: 407,
      state: 0, sound: 'theater_decision_common',
    },
  );
  assert.deepEqual(run(tm, 1), [{ ev: 'pick-disappear', index: 0, value: 407 }]);
  run(tm, 2);
  assert.equal(tm.state.screen, 56);
  assert.deepEqual(run(tm, 1), [{ ev: 'pick-closed', k: 0, value: 407, mouth: 0 }]);
  assert.equal(tm.state.screen, 55);
  assert.deepEqual(tm.state.draft, { ci: 57, params: ['407', '-1'] });
  assert.equal(tm.state.editor.complete, false);

  const o1 = tm.tap(...pc(tm, 'm_pnlTypeB_Touch_Line1_Btn'));
  assert.deepEqual(o1, { hit: 'm_pnlTypeB_Touch_Line1_Btn', intent: 'theater-pick-open', k: 1, list: 42, sub: -1, items: 5 });
  tm.tick();
  assert.equal(tm.touchRect('m_pnlTouch_RightBtn'), null);
  assert.equal(tapName(tm, 'm_pnlTouch_ThumbnailArea').value, 0);
  run(tm, 4);
  assert.deepEqual(tm.state.draft, { ci: 57, params: ['407', '0'] });
  assert.equal(tm.state.editor.complete, true);
  assert.deepEqual(tm.touchRect('m_pnlTouch_ConfirmBtn'), { x: 1130, y: 470, w: 150, h: 112 });
  assert.equal(tapName(tm, 'm_pnlTouch_ConfirmBtn').intent, 'theater-script-confirm');
  run(tm, 3);
  assert.deepEqual(srv(server), [[57, ['407', '0']]]);
  assert.equal(tm.state.itemEditMode, 0);
});

test('thm picker: categories (list 41) follow __InitCategoryBtnList @0x2304e8 / __ChangeCategory @0x2303d0', () => {
  const { tm } = editorScene([]);
  open54(tm, 'BG');
  tapName(tm, 'm_pnlTypeB_Touch_Line0_Btn');
  tm.tick();
  assert.equal(tm.touchRect('m_pnlTouch_CategoryBtn#0'), null);
  assert.deepEqual(tm.touchRect('m_pnlTouch_CategoryBtn#1'), { x: 641, y: 107, w: 208, h: 60 });
  assert.deepEqual(tm.touchRect('m_pnlTouch_CategoryBtn#7'), { x: 846, y: 47, w: 208, h: 60 });
  assert.deepEqual(tm.touchRect('m_pnlTouch_CategoryBtn#18'), { x: 1051, y: 287, w: 208, h: 60 });
  assert.deepEqual(
    tm.tap(...pc(tm, 'm_pnlTouch_CategoryBtn#1')),
    {
      hit: 'm_pnlTouch_CategoryBtn', intent: 'theater-pick-category', cat: 1, sub: 0, items: 3,
      sound: 'theater_param_sel_menu_tab_click',
    },
  );
  assert.deepEqual(tm.state.picker.items.map((i) => i.entry.value), [407, 408, 409]);
  assert.equal(tm.touchRect('m_pnlTouch_CategoryBtn#1'), null);
  assert.ok(tm.touchRect('m_pnlTouch_CategoryBtn#0'));
  tm.tick();
  assert.equal(tm.touchRect('m_pnlTouch_RightBtn'), null);
  assert.equal(tm.tap(...pc(tm, 'm_pnlTouch_ThumbnailArea#2')).value, 409);
  run(tm, 4);
  assert.equal(tm.state.editor.draft.params[0].value, 409);

  tapName(tm, 'm_pnlTypeB_Touch_Line0_Btn');
  tm.tick();
  assert.equal(tm.tap(640, 212).intent, 'theater-miss');
  assert.deepEqual(
    tm.tap(300, 212),
    { hit: 'm_pnlTouch_CloseArea', intent: 'theater-pick-close', sound: 'theater_cancel_common' },
  );
  run(tm, 2);
  assert.equal(tm.state.screen, 56);
  assert.deepEqual(run(tm, 1), [{ ev: 'pick-closed', k: 0, value: null, mouth: 0 }]);
  assert.equal(tm.state.editor.draft.params[0].value, 409);
});

test('thm picker: paging and hold follow OnAction_ScrollBtn @0x22f2e0 + ProcessTick @0x22ef10', () => {
  const { tm } = editorScene([]);
  open54(tm, 'BG');
  tapName(tm, 'm_pnlTypeB_Touch_Line0_Btn');
  run(tm, 2);
  assert.deepEqual(
    tm.tap(1234, 633.5),
    { hit: 'm_pnlTouch_RightBtn', intent: 'theater-pick-page', dir: 1, index: 3 },
  );
  const valsR = [];
  for (let i = 0; i < 13; i += 1) {
    tm.tick();
    valsR.push(tm.state.picker.sc.state.value);
    if (i === 0) assert.equal(tm.touchRect('m_pnlTouch_LeftBtn'), null);
    if (i === 1) assert.deepEqual(tm.touchRect('m_pnlTouch_LeftBtn'), { x: 0, y: 543, w: 92, h: 181 });
  }
  assert.deepEqual(valsR, [113, 198, 262, 310, 346, 373, 393, 408, 419, 427, 433, 438, 438]);
  assert.equal(tm.state.picker.first, 3);

  const lPt = pc(tm, 'm_pnlTouch_LeftBtn');
  assert.deepEqual(tm.tap(...lPt), { hit: 'm_pnlTouch_LeftBtn', intent: 'theater-pick-page', dir: -1, index: 0 });
  const valsL = [];
  for (let i = 0; i < 14; i += 1) { tm.tick(); valsL.push(tm.state.picker.sc.state.value); }
  assert.deepEqual(valsL, [325, 240, 176, 128, 92, 65, 45, 30, 19, 11, 5, 0, 0, 0]);
  assert.equal(tm.touchRect('m_pnlTouch_LeftBtn'), null);

  tm.back();
  tapName(tm, 'm_pnlTypeB_Touch_Line0_Btn');
  run(tm, 2);
  assert.deepEqual(tm.touchDown(1234, 633.5), { hit: 'm_pnlTouch_RightBtn', intent: 'theater-pick-page-hold', dir: 1 });
  const holdSeq = [];
  for (let i = 0; i < 10; i += 1) {
    tm.tick();
    const s = tm.state.picker.sc.state;
    holdSeq.push(`${s.value}/${s.alignTarget}`);
    assert.equal(tm.state.picker.page.armed, i >= ROP6_THEATER_PICKER_PAGE.arm);
  }
  assert.deepEqual(holdSeq, ['0/0', '0/0', '0/0', '0/0', '0/0', '0/0', '0/584', '150/730', '299/876', '447/1022']);
  assert.deepEqual(tm.touchUp(1234, 633.5), { hit: 'm_pnlTouch_RightBtn', intent: 'theater-pick-page-consumed' });
  const settle = [];
  for (let i = 0; i < 13; i += 1) { tm.tick(); settle.push(tm.state.picker.sc.state.value); }
  assert.deepEqual(settle, [594, 705, 788, 850, 897, 932, 958, 978, 993, 1004, 1012, 1018, 1022]);
  assert.equal(tm.state.picker.first, 7);
});

test('thm picker: drag, SE and flick follow OnKeyPress_ListArea @0x22f4b4 + UIHelper_ScrollContainer', () => {
  const { tm } = editorScene([]);
  open54(tm, 'BG');
  tapName(tm, 'm_pnlTypeB_Touch_Line0_Btn');
  run(tm, 2);
  assert.deepEqual(tm.touchDown(458, 622), { hit: 'm_pnlListArea', intent: 'theater-pick-press', index: 2 });
  tm.touchMove(452, 622);
  assert.equal(tm.state.picker.sc.state.value, 0);
  assert.equal(tm.state.picker.pressed, 2);
  tm.touchMove(448, 622);
  assert.equal(tm.state.picker.sc.state.value, 0);
  assert.equal(tm.state.picker.sc.state.dragging, true);
  assert.deepEqual(
    tm.touchMove(300, 622),
    { hit: 'm_pnlListArea', intent: 'theater-pick-scroll', sound: ROP6_THEATER_PICKER_SE },
  );
  assert.equal(tm.state.picker.sc.state.value, 148);
  assert.equal(tm.state.picker.pressed, null);
  assert.deepEqual(tm.touchUp(300, 622), { hit: 'm_pnlListArea', intent: 'theater-pick-release' });
  assert.equal(tm.state.picker.selected, null);
  run(tm, 1);
  assert.equal(tm.state.picker.sc.state.value, 146);

  const flick = { type: 9, down: { x: 458, y: 622 }, cur: { x: 200, y: 622 }, elapsed: 100, speedX: 100, speedY: 0 };
  assert.equal(tm.state.picker.sc.getAlignBaseValue(148 + 1460), 1606);
  tm.touchDown(458, 622);
  tm.touchMove(448, 622);
  tm.touchMove(300, 622);
  assert.equal(tm.state.picker.sc.state.value, 294);
  tm.touchUp(200, 622, { flick });
  assert.equal(tm.state.picker.sc.state.flickTarget, tm.state.picker.sc.getAlignBaseValue(294 + 1460));
  assert.equal(tm.state.picker.sc.state.flickTarget, 1752);
  assert.equal(tm.state.picker.sc.state.flicking, true);
});

test('thm picker: mouth and the base-value refusal follow SubListBtn @0x228f18 / OnKeyPress_MouthClose @0x22f3e4', () => {
  const { tm } = editorScene([[57, '407,0']]);
  open54(tm, 'Char');
  tm.tap(...tab55(tm, 1));
  assert.deepEqual(
    tm.tap(1013, 554),
    {
      hit: 'm_pnlTypeB_Touch_Line5_Btn', intent: 'theater-param-refused', k: 3,
      key: 'cmd_param_need_base_value_char', notice: '인물 항목을 먼저 설정하여 주세요.',
    },
  );
  const o0 = tm.tap(113, 554);
  assert.equal(o0.list, 26);
  assert.equal(o0.items, 28);
  tm.tick();
  assert.deepEqual(tm.touchRect('m_pnlTouch_TextArea'), { x: 103, y: 551, w: 126, h: 143 });
  assert.deepEqual(tm.touchRect('m_pnlTouch_ThumbnailArea'), { x: 249, y: 551, w: 126, h: 143 });
  assert.equal(tapName(tm, 'm_pnlTouch_ThumbnailArea').value, 0);
  run(tm, 4);

  const o5 = tm.tap(1013, 554);
  assert.equal(o5.list, 23);
  assert.equal(o5.sub, 0);
  assert.equal(o5.items, 10);
  tm.tick();
  assert.deepEqual(tm.touchRect('m_pnlTouch_MouthClose'), { x: 837, y: 419, w: 443, h: 90 });
  assert.deepEqual(
    tm.tap(1058.5, 464),
    { hit: 'm_pnlTouch_MouthClose', intent: 'theater-pick-mouth', mouth: 1, sound: 'theater_radiobtn_common' },
  );
  assert.equal(tapName(tm, 'm_pnlTouch_ThumbnailArea').value, 0);
  assert.deepEqual(run(tm, 4), [
    { ev: 'pick-disappear', index: 0, value: 0 },
    { ev: 'pick-closed', k: 3, value: 0, mouth: 1 },
  ]);

  tm.tap(653, 554);
  tm.tick();
  assert.equal(tm.tap(...pc(tm, 'm_pnlTouch_ThumbnailArea#2')).value, 2);
  run(tm, 4);
  tm.tap(833, 554);
  tm.tick();
  assert.equal(tapName(tm, 'm_pnlTouch_ThumbnailArea').value, 1);
  run(tm, 4);
  assert.deepEqual(tm.state.draft, { ci: 23, params: ['0', '2', '1', '1'] });
  assert.equal(tm.state.editor.complete, true);
});

test('thm picker: lock notice, buy refusal, close without a pick (ProcessTick @0x22ef7a / OnAction_CloseBtn @0x22f2c4 / back())', () => {
  const lockGate = { ...ROP6_THEATER_GATE_OPEN, switchChar: () => 0 };
  const { tm: tmLock } = freshTheaterWithServer((s) => {
    scene(s, 'ed');
    s.request('/theater/insertscript', { si: '1', ci: '57', p: '407,0' });
  }, { gate: lockGate });
  tabTo(tmLock, 'm_pnlBottomBar_Touch_SceneBtn');
  tmLock.tap(1125, 166);
  open54(tmLock, 'Talk');
  assert.equal(tmLock.tap(105, 554).list, 20);
  tmLock.tick();
  const s1 = tapName(tmLock, 'm_pnlTouch_ThumbnailArea');
  assert.equal(s1.intent, 'theater-pick-select');
  assert.equal(s1.state, 1);
  const lockText = roP6TheaterPickerItems(buildRoP6TheaterParamLists(tables(), lockGate), 20, -1, lockGate)[1].entry.lock;
  assert.ok(lockText.startsWith('[사용 조건]'));
  assert.deepEqual(run(tmLock, 1), [{ ev: 'pick-notice', index: 1, notice: lockText }]);
  assert.equal(tmLock.state.screen, 56);
  assert.equal(tmLock.state.picker.selected, null);
  assert.equal(tapName(tmLock, 'm_pnlTouch_TextArea').value, -1);
  assert.deepEqual(run(tmLock, 4), [
    { ev: 'pick-disappear', index: 0, value: -1 },
    { ev: 'pick-closed', k: 0, value: -1, mouth: 0 },
  ]);

  const buyGate = { ...ROP6_THEATER_GATE_OPEN, cosBuyState: () => 1 };
  const { tm: tmBuy } = freshTheaterWithServer((s) => {
    scene(s, 'ed');
    s.request('/theater/insertscript', { si: '1', ci: '57', p: '407,0' });
  }, { gate: buyGate });
  tabTo(tmBuy, 'm_pnlBottomBar_Touch_SceneBtn');
  tmBuy.tap(1125, 166);
  open54(tmBuy, 'Char');
  tmBuy.tap(113, 554);
  tmBuy.tick();
  assert.equal(tapName(tmBuy, 'm_pnlTouch_ThumbnailArea').value, 0);
  run(tmBuy, 4);
  assert.deepEqual(
    tmBuy.tap(293, 554),
    { hit: 'm_pnlTypeB_Touch_Line1_Btn', intent: 'theater-pick-open', k: 1, list: 24, sub: 0, items: 5, net: 18 },
  );
  tmBuy.tick();
  assert.equal(tmBuy.touchRect('m_pnlTouch_ThumbnailArea'), null);
  assert.deepEqual(tmBuy.touchRect('m_pnlTouch_ItemBuyBtn'), { x: 98, y: 513, w: 138, h: 76 });
  assert.deepEqual(
    tmBuy.tap(167, 540),
    { hit: 'm_pnlTouch_ItemBuyBtn', intent: 'shop-buy', refusal: 'rop6-theater-picker-buy', index: 0 },
  );
  run(tmBuy, 2);
  assert.equal(tmBuy.state.screen, 56);

  assert.deepEqual(tmBuy.tap(45, 480.5), { hit: 'm_pnlTouch_CloseBtn', intent: 'theater-pick-close' });
  assert.deepEqual(run(tmBuy, 3), [{ ev: 'pick-closed', k: 1, value: null, mouth: 0 }]);
  assert.equal(tmBuy.state.editor.draft.params[1].value, -1);

  tmBuy.tap(293, 554);
  assert.equal(tmBuy.back(), 55);
  assert.equal(tmBuy.state.picker, null);
  assert.equal(tmBuy.state.editor.draft.params[1].value, -1);
  assert.deepEqual(tmBuy.backKey(), { handled: false, intent: 'theater-backkey-unhandled' });
  tmBuy.back();
  assert.deepEqual(tmBuy.backKey(), { handled: false, intent: 'theater-backkey-unhandled' });
});

test('thm picker: the content-16 voice arrows go dead after a pick-less reopen (B014 §1.8.4) through production', () => withStrictOriginalPolicy(() => {
  const { tm } = editorScene([[57, '407,0']]);
  open54(tm, 'Sound');
  tm.tap(...tab55(tm, 4));
  assert.equal(tm.tap(105, 554).list, 27);
  tm.tick();
  assert.equal(tapName(tm, 'm_pnlTouch_ThumbnailArea').value, 0);
  run(tm, 4);
  assert.equal(tm.tap(788, 530).value, 6227);
  tm.tap(105, 554);
  tm.tick();
  assert.equal(tm.tap(300, 212).intent, 'theater-pick-close');
  run(tm, 3);
  assert.deepEqual(tm.tap(788, 530), { hit: 'm_pnlTypeC_Touch_Line6_RBtn', intent: 'theater-param-empty', k: 1, dir: 1 });
  assert.equal(tm.state.editor.draft.params[1].value, 6227);
  assert.deepEqual(tm.tap(1053, 529).audio, [{ op: 'play', bus: 2, slot: 0, id: 6227, loop: 1 }]);
}));

test('thm list: tick republishes the hit oracle on editor/picker transitions', () => {
  const { tm } = editorScene([]);
  cat54(tm, 'BG');
  assert.deepEqual(tm.tick(), { form: 55, value: 0, scrolling: false });
  tapName(tm, 'm_pnlTypeB_Touch_Line0_Btn');
  assert.deepEqual(tm.tick(), { form: 56, value: 0, scrolling: true });
  assert.deepEqual(tm.tick(), { form: 56, value: 0, scrolling: false });
  tapName(tm, 'm_pnlTouch_ThumbnailArea');
  assert.equal(tm.tick().scrolling, true);
  assert.equal(tm.tick().scrolling, true);
  assert.equal(tm.tick().scrolling, true);
  const t4 = tm.tick();
  assert.equal(t4.form, 55);
  assert.equal(t4.scrolling, false);
});

test('thm editor: host rop6TmTickTheater persists insert and modify commits on the 3rd close tick (OnSpriteEnd_CheckClose @0x228b5c -> CmdEditerCB_Close @0x232204)', () => {
  const { tm, server } = editorScene([[57, '407,0']]);
  const { info, blobs, tables } = loadStaged();
  const appSrc = fs.readFileSync(path.join(here, '..', 'src', 'packs', 'rop6', 'index.js'), 'utf8');
  const slice = (startTok, endTok) => {
    const i = appSrc.indexOf(startTok);
    const j = appSrc.indexOf(endTok, i);
    assert.ok(i > 0 && j > i, `missing slice ${startTok}..${endTok}`);
    return appSrc.slice(i, j);
  };
  const storage = new Map();
  let persistWrites = 0;
  const scope = {
    ROP6_THEATER_LS_KEY: 'rop6.theater.dat.v1',
    rop6TheaterServer: server,
    rop6HubScreen: { kind: 'theater', screen: tm },
    rop6Rb: {
      storage: {
        handle: () => ({
          getItem: (k) => storage.get(k) ?? null,
          setItem: (k, v) => { persistWrites += 1; storage.set(k, v); },
        }),
      },
    },
    serializeRoP6TheaterDat,
    rop6UiSound: () => {},
    rop6UiSoundLinked: () => {},
    rop6HubBack: () => {},
    rop6TheaterSoundAction: () => null,
    rop6ThmAfterTap: () => {},
    rop6ThmPublish: () => {},
    rop6StepTheaterPlayTick: () => {},
    rop6TmPlayEvents: () => {},
    rop6MaybeHandleTheaterImport: () => false,
    parseRoP6TheaterBundle: () => null,
    importIntoRoP6TheaterState: () => ({}),
    canvas: { dataset: {} },
    play: { audio: { stopChannel: () => {}, chPlaySound: () => {} } },
  };
  Function(
    'scope',
    `with (scope) {\n${slice('    const rop6TmPersist = ', '\n    const rop6TmEnter =')}\n${slice('    const rop6TmTap = ', '\n    const rop6TmPaint =')}\n${slice('    let rop6TmScrollKey = ', '\n    shell._rop6Theater =')}\nscope.persist = rop6TmPersist;\nscope.tap = rop6TmTap;\nscope.tick = rop6TmTickTheater;\n}`,
  )(scope);

  const reloadScripts = () => {
    const raw = storage.get('rop6.theater.dat.v1');
    assert.ok(raw, 'theater .dat present in storage');
    const parsed = parseRoP6TheaterDat(raw);
    assert.ok(parsed.state, 'theater .dat deserializes cleanly');
    const st = createRoP6TheaterState();
    Object.assign(st, parsed.state);
    const srv2 = createRoP6TheaterServer(st, {
      cash: 0,
      buildBundle: (state, story, meta) => buildRoP6TheaterBundle(state, story, meta),
    });
    const tm2 = mountRoP6Theater({
      blobs, infoBytes: info, server: srv2, play: { createRoP6TheaterPlay },
      tables, gate: ROP6_THEATER_GATE_OPEN,
    });
    tm2.enter();
    tabTo(tm2, 'm_pnlBottomBar_Touch_SceneBtn');
    tm2.tap(1125, 166);
    return {
      dat: st.scenes[0].scripts.map((r) => [r.ci, r.params]),
      srv: srv(srv2),
      ui: tm2.state.scripts.map((r) => [r.cmd_idx, r.param]),
    };
  };

  scope.persist();
  assert.deepEqual(reloadScripts(), {
    dat: [[57, ['407', '0']]],
    srv: [[57, ['407', '0']]],
    ui: [[57, ['407', '0']]],
  });

  // Insert script via confirm tap -> 3 close ticks -> reload from storage
  open54(tm, 'Delay');
  const confirm = scope.tap(...pc(tm, 'm_pnlTouch_ConfirmBtn'));
  assert.equal(confirm.intent, 'theater-script-confirm');
  assert.deepEqual(tm.state.editor.closing, { ticks: 3 });
  assert.deepEqual(reloadScripts().srv, [[57, ['407', '0']]], 'not yet committed before the 3rd close tick');
  scope.tick();
  scope.tick();
  assert.deepEqual(reloadScripts().srv, [[57, ['407', '0']]], 'still closing on tick 2');
  const writesBeforeInsert = persistWrites;
  scope.tick();
  assert.equal(tm.state.screen, 54);
  assert.equal(persistWrites, writesBeforeInsert + 1, 'tick-time commit persisted on the 3rd close tick');
  assert.deepEqual(reloadScripts(), {
    dat: [[57, ['407', '0']], [21, ['1']]],
    srv: [[57, ['407', '0']], [21, ['1']]],
    ui: [[57, ['407', '0']], [21, ['1']]],
  });

  // Modify script via edit -> step param -> confirm tap -> 3 close ticks -> reload from storage
  assert.equal(scope.tap(1105, 291).intent, 'theater-script-edit');
  tm.tick();
  assert.equal(scope.tap(...pc(tm, 'm_pnlTypeA_Touch_Line1_RBtn')).value, 6);
  assert.equal(scope.tap(...pc(tm, 'm_pnlTouch_ConfirmBtn')).intent, 'theater-script-confirm');
  scope.tick();
  scope.tick();
  const writesBeforeModify = persistWrites;
  scope.tick();
  assert.equal(persistWrites, writesBeforeModify + 1, 'tick-time modify commit persisted on the 3rd close tick');
  assert.deepEqual(reloadScripts(), {
    dat: [[57, ['407', '0']], [21, ['6']]],
    srv: [[57, ['407', '0']], [21, ['6']]],
    ui: [[57, ['407', '0']], [21, ['6']]],
  });

  // Cancel close does not rewrite storage on the 3rd close tick
  open54(tm, 'Delay');
  assert.equal(scope.tap(640, 141).intent, 'theater-back');
  const writesBeforeCancel = persistWrites;
  scope.tick();
  scope.tick();
  scope.tick();
  assert.equal(persistWrites, writesBeforeCancel);
  assert.deepEqual(reloadScripts().srv, [[57, ['407', '0']], [21, ['6']]]);
});

test('thm editor: host media-end hook routes active preview channel completion into tm.previewEnded(list), resumes menu BGM on list 10, and ignores unrelated channels (SoundCBImpl @0x18e0b8 -> CB_SoundEnd @0x229110)', () => {
  const { tm } = editorScene([[57, '407,0']]);
  const appSrc = fs.readFileSync(path.join(here, '..', 'src', 'packs', 'rop6', 'index.js'), 'utf8');
  const audStart = appSrc.indexOf('    const rop6TmAudio = ');
  const audEnd = appSrc.indexOf('\n    const rop6TmEnter', audStart);
  const tapStart = appSrc.indexOf('    const rop6TmTap = ');
  const tapEnd = appSrc.indexOf('\n    const rop6TmPaint', tapStart);
  const onEndedLine = appSrc.split('\n').find((s) => s.trimStart().startsWith('rop6AudioHost.hooks.onEnded ='));
  assert.ok(audStart > 0 && audEnd > audStart && tapStart > 0 && tapEnd > tapStart && onEndedLine);

  const audioOps = [];
  const channelEnds = [];
  let publishes = 0;
  const rop6AudioHost = { hooks: {} };
  const canvas = { dataset: {} };
  const scope = {
    rop6HubScreen: { kind: 'theater', screen: tm },
    rop6UiSound: () => {},
    rop6UiSoundLinked: () => {},
    rop6TmPersist: () => {},
    rop6MaybeHandleTheaterImport: () => false,
    parseRoP6TheaterBundle: () => null,
    importIntoRoP6TheaterState: () => ({}),
    canvas,
    rop6HubBack: () => {},
    rop6TheaterSoundAction: () => null,
    titleHosts: {
      audio: {
        channelEnded: (bus, slot) => channelEnds.push(`${bus}:${slot}`),
      },
    },
    rop6AudioHost,
    play: {
      audio: {
        stopChannel: (bus, slot) => audioOps.push({ op: 'stop', bus, slot }),
        chPlaySound: (bus, slot, id, loop) => audioOps.push({ op: 'play', bus, slot, id, loop }),
      },
    },
    rop6ThmPublish: () => {
      publishes += 1;
      const o = roP6TheaterOracleStrings(tm);
      canvas.dataset.rop6TheaterHits = o.hits;
      canvas.dataset.rop6TheaterRows = o.rows;
    },
    rop6ThmAfterTap: () => { scope.rop6ThmPublish(); },
  };
  const hostTap = Function(
    'scope',
    `with (scope) {\n${appSrc.slice(audStart, audEnd)}\n${appSrc.slice(tapStart, tapEnd)}\n${onEndedLine}\nreturn rop6TmTap;\n}`,
  )(scope);

  // Start BGM preview (list 10, channel 0:0, id 471, loop 1)
  open54(tm, 'Sound');
  const playBtn = pc(tm, 'm_pnlTypeA_Touch_Line1_PlayBtn');
  const startRes = hostTap(...playBtn);
  assert.equal(startRes.playing, true);
  assert.deepEqual(tm.state.scriptEditer.play, { list: 10, k: 0 });
  assert.deepEqual(audioOps, [{ op: 'play', bus: 0, slot: 0, id: 471, loop: 1 }]);

  // Unrelated channel completions (FX 1:1, VOICE 2:0) do not end the BGM preview
  const pubBeforeUnrelated = publishes;
  rop6AudioHost.hooks.onEnded(1, 1);
  rop6AudioHost.hooks.onEnded(2, 0);
  assert.deepEqual(channelEnds, ['1:1', '2:0']);
  assert.deepEqual(tm.state.scriptEditer.play, { list: 10, k: 0 });
  assert.equal(audioOps.length, 1);
  assert.equal(publishes, pubBeforeUnrelated);

  // Matching channel completion (BGM 0:0) delivers list 10 to tm.previewEnded(10), resumes menu BGM 482, and refreshes
  rop6AudioHost.hooks.onEnded(0, 0);
  assert.deepEqual(channelEnds, ['1:1', '2:0', '0:0']);
  assert.equal(tm.state.scriptEditer.play, null);
  assert.deepEqual(audioOps, [
    { op: 'play', bus: 0, slot: 0, id: 471, loop: 1 },
    { op: 'play', bus: 0, slot: 0, id: 482, loop: -1 },
  ]);
  assert.equal(publishes, pubBeforeUnrelated + 1);

  // A subsequent 0:0 end when no preview is active is a no-op
  rop6AudioHost.hooks.onEnded(0, 0);
  assert.equal(audioOps.length, 2);
  assert.equal(publishes, pubBeforeUnrelated + 1);

  // Next PlayBtn tap starts a fresh preview instead of stopping a finished one
  const restartRes = hostTap(...playBtn);
  assert.equal(restartRes.playing, true);
  assert.deepEqual(tm.state.scriptEditer.play, { list: 10, k: 0 });
  assert.deepEqual(audioOps.at(-1), { op: 'play', bus: 0, slot: 0, id: 471, loop: 1 });

  // Switch to SE tab (tab 1, content 13, list 12, channel 1:1) and start SE preview
  hostTap(...tab55(tm, 1));
  audioOps.length = 0;
  const seStart = hostTap(...pc(tm, 'm_pnlTypeA_Touch_Line1_PlayBtn'));
  assert.equal(seStart.playing, true);
  assert.deepEqual(tm.state.scriptEditer.play, { list: 12, k: 1 });
  assert.deepEqual(audioOps, [{ op: 'play', bus: 1, slot: 1, id: 37, loop: 1 }]);

  // BGM 0:0 completion is ignored while SE 1:1 preview (list 12) is active
  rop6AudioHost.hooks.onEnded(0, 0);
  assert.deepEqual(tm.state.scriptEditer.play, { list: 12, k: 1 });
  assert.equal(audioOps.length, 1);

  // Matching SE 1:1 completion clears play state without starting menu BGM (list 12 !== 10)
  const pubBeforeSeEnd = publishes;
  rop6AudioHost.hooks.onEnded(1, 1);
  assert.equal(tm.state.scriptEditer.play, null);
  assert.equal(audioOps.length, 1);
  assert.equal(publishes, pubBeforeSeEnd + 1);
});
});
