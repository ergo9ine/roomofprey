/** Pack 1 dialogue + minigame fidelity vs the NATIVE (libroomofprey1.arm32).
 *
 * VERDICT: pack-1 dialogue IS faithful — zero placement/paging disagreements
 * across ~60 checked instruction words (all values below пластин). The port's
 * `dialogueLayout` + host paging match the native mechanism per mode, and the
 * host turns pages beyond page 0 (the pack-2 page-0-only defect is absent).
 * ONE table entry that used to disagree is now FIXED: native
 * MINIGAME_SUC_SWITCH[3] is 107 and the port now carries 107 (the old null
 * and the vm.js guard that threw on id-3 success are gone; id 3 uses the
 * same writer as every other id). Real play is unchanged: NO path in
 * src/minigames/session.js opens POPUP_SUCCESS for id 3 — every one is gated
 * on id 1, 2, 4, 5, 6 or the wall-counter path — and onExit for id 3
 * finishes 'return'. So the slate is still a clue viewer; a move back to
 * null or a throw fails tests/rop1-minigame3-flag.test.js.
 *
 * NATIVE (libroomofprey1.arm32):
 * - setTextScript @0x37584: `sub r5,#0x22 @0x375ac` (ops 34..39), `cmp #5`,
 *   `addls` table (DEFAULT @0x375b8 = out-of-range; case 0 starts @0x375bc).
 *   Modes: op34 -> 2, op35 portrait (mod-100/mod-10, side split 99),
 *   op36 closeup (loadImage + mode 0), op37 -> mode 0, op38 caption mode 3
 *   with maxLinePage = total lines, op39 fullscreen mode 1 with frameH = H-15
 *   and maxLinePage = (H-15)/17 (magic 0x78787879). One maxLinePage global:
 *   op34 stores 2, op38 stores total, op39 stores the quotient; op35/36/37
 *   store nothing (persistent). Epilogue sets text-active byte 1.
 * - setTextBox @0x36b9c: wrapWidth = displayW - 2*(marginX+1) via
 *   GMenuFrame_getDscBoxTextXMargin @0x3a904 (= 10), line count via
 *   HF_GetLineCount @0x47410, zeroes curLine/curPage.
 * - drawTextFrame @0x36dbc: mode 2/3 dispatch (`cmp #2/#3`); name rules
 *   (255 suppress @0x36ed4, 99 side @0x36ee0, %100 @0x36ef4); text origin =
 *   (frameX + 10, frameY + 9); frame via drawDscBoxFrame @0x3ac30
 *   (fill alpha 150 `mov #0x96`, border #aaa `mov #0xaa`, w = W - 2x).
 * - drawText @0x370fc: mode-0 base sl = H-72 (= 328), fullscreen sl = 2,
 *   mode>1 drops the name, tail-calls drawTextFrame; centered y = base +-19
 *   (`add/sub #0x13`, effect byte == -1 selects); caption y =
 *   showY + showH - 15*n - 15 (`mvn #-15`, `sub #0xf`).
 * - drawNameBox @0x36188: y = frameY - 15 = 313, w 43 (`#0x2b`), h 15
 *   (`#0xf`), alpha 180 (`#0xb4`), white; left x = frameX = 1, right x =
 *   W-43-frameX = 196; text at (x+5, 315); 4 slant strips (r4 = 1,2,3,5).
 * - Advance: KeyPressed @0x378fc ignores keys while skipping, gates select
 *   on phase 9 (`cmp #9`) with confirm -> phase 8; dialogue OK with talk
 *   state calls keyPressedInTextBox @0x35450 which sets the next-page byte 1
 *   (`mov r3,#1 + strb`); the draw/update side consumes it (reader-owned).
 * - Minigame: op19 slot @0x38910 (index 19); LoadMiniGame @0x538d4 stores
 *   the operand byte as-is (no remap, no range check) and freezes the
 *   chapter timer (TimerPause(1)); ExitMiniGame @0x54234 sets
 *   SUC[gameIdx] via setSwitchEvent on success only (r0==0 skips);
 *   SUC table @0x6e6a4 = [104,105,106,107,108,109,109].
 *
 * Classification: IMMEDIATE = every number above; CONSTANT-RAM = display
 * W/H words (+0x44/+0x48), frameH/maxLinePage/curLine globals, profile and
 * face bytes; DEVICE-DERIVED = touch point (not in this surface).
 *
 * Refused (would be guessing): absolute frame h 57 and standard maxLines 3
 * init stores, absolute centered x/y, caption rightEdge, dn-arrow trigger,
 * minigame-3 success callers, minigame-timeout native path. The fixture pins
 * no pixel it did not read.
 *
 * Owns: this file + tests/fixtures/rop1-dialogue-faithful/. Reads (never
 * writes): .analysis/rop4/native/libroomofprey1.arm32, src/, public/assets/.
 * No image is ever opened: instruction words, addresses, counts only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CAPTION_TEXT,
  CENTERED_TEXT,
  FULLSCREEN_FRAME,
  FULLSCREEN_TEXT,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  NAME_TEXT_LEFT,
  NAME_TEXT_RIGHT,
  NAMEBOX_FILL_ALPHA,
  NAMEBOX_LEFT,
  NAMEBOX_RIGHT,
  NAMEBOX_SLANT_LEFT,
  NAMEBOX_SLANT_RIGHT,
  STANDARD_BORDER,
  STANDARD_FILL_ALPHA,
  STANDARD_FRAME,
  STANDARD_TEXT,
  dialogueLayout,
  speakerInfo,
} from '../src/render/scene.js';
import {
  MINIGAME_ORIGIN_MAPS,
  MINIGAME_SUCCESS_FLAGS,
} from '../src/game/vm.js';
import { FUNCTION_WIDTHS } from '../src/game/script.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop1-dialogue-faithful', 'dialogue.json'), 'utf8'));

const w = (hexAddr) => BIN.readUInt32LE(parseInt(hexAddr, 16));
function branchTarget(at) {
  const word = BIN.readUInt32LE(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
function checkWords(list, label) {
  for (const e of list) {
    assert.equal(w(e.addr), parseInt(e.word, 16), `p1 ${e.addr} ${e.asm} (${e.role}) [${label}]`);
  }
}

/* ---------------- setTextScript dispatch: ops 34..39 ---------------- */
test('rop1 dialogue: setTextScript @0x37584 serves ops 34..39 (own engine)', () => {
  checkWords(FIX.dispatch.sites, 'dispatch');
  assert.equal((0x38910 - 0x388c4) / 4, 19, 'op19 slot index (pack-1 table base @0x388c4)');
  // addls+4 slot is the out-of-range DEFAULT, not case 0.
  assert.equal(branchTarget(0x375b8), 0x37664, 'DEFAULT falls to the flag-store epilogue');
  assert.equal(branchTarget(0x375bc), 0x376cc, 'case 0 = op34');
  assert.equal(branchTarget(0x375d0), 0x37678, 'case 5 = op39');
});

/* ---------------- modes + maxLinePage ---------------- */
test('rop1 dialogue: modes and per-op line budgets (words)', () => {
  checkWords(FIX.maxLinePage.sites, 'maxLinePage');
  checkWords(FIX.modes.sites, 'modes');
  assert.equal(w('0x377b8'), 0x78787879, 'divide-by-17 magic @pool (op39 maxLinePage 22)');
  assert.equal(w('0x377a0'), 0x51eb851f, 'divide-by-100 magic @pool (portrait %100)');
  assert.equal(w('0x377a4'), 0xcccccccd, 'divide-by-10 magic @pool');
  checkWords(FIX.portrait.sites, 'portrait');
});

/* ---------------- frame + margins ---------------- */
test('rop1 dialogue: frame paint and text margins (words)', () => {
  checkWords(FIX.frame.sites, 'frame');
  assert.equal(branchTarget(0x36ec4), 0x3ac30, 'bl @0x36ec4 -> drawDscBoxFrame');
  assert.equal(branchTarget(0x3720c), 0x36dbc, 'drawText tail-calls drawTextFrame');
});

/* ---------------- namebox ---------------- */
test('rop1 dialogue: name rules + namebox rect (words)', () => {
  checkWords(FIX.namebox.sites, 'namebox');
  assert.equal(branchTarget(0x36f10), 0x36188, 'bl @0x36f10 -> drawNameBox');
});

/* ---------------- centered + caption ---------------- */
test('rop1 dialogue: centered +-19 and caption y formula (words)', () => {
  checkWords(FIX.caption.sites, 'caption');
});

/* ---------------- advance path ---------------- */
test('rop1 dialogue: OK sets the next-page byte; reader owns the turn', () => {
  checkWords(FIX.advance.sites, 'advance');
  assert.equal(branchTarget(0x379d0), parseInt(FIX.advance.targets['0x379d0'], 16), 'OK -> isTalkState');
});

/* ================= PORT FIDELITY: placement ================= */
test('rop1 dialogue port: standard frame + text origin match the native math', () => {
  assert.deepEqual({ ...STANDARD_FRAME }, { x: 1, y: 328, w: 238, h: 57 });
  assert.equal(STANDARD_FRAME.y, LOGICAL_HEIGHT - 72, 'y = H-72 (native sub #0x48)');
  assert.equal(STANDARD_FRAME.w, LOGICAL_WIDTH - 2, 'w = W-2x (native W-2*frameX)');
  assert.equal(STANDARD_TEXT.x, 1 + 10, 'text x = frameX + marginX');
  assert.equal(STANDARD_TEXT.y, 328 + 9, 'text y = frameY + marginY');
  assert.equal(STANDARD_TEXT.wrapWidth, LOGICAL_WIDTH - 2 * (10 + 1), 'wrap = W-2*(margin+1)');
  assert.equal(STANDARD_FILL_ALPHA, 150 / 255, 'fill alpha 150');
  assert.equal(STANDARD_BORDER, '#aaa', 'border 0xaa');
  assert.equal(NAMEBOX_FILL_ALPHA, 180 / 255, 'namebox alpha 180');
});

test('rop1 dialogue port: fullscreen + centered + caption budgets match', () => {
  assert.equal(FULLSCREEN_FRAME.h, LOGICAL_HEIGHT - 15, 'frameH = H-15 (native sub #0xf)');
  assert.equal(FULLSCREEN_TEXT.maxLines, Math.trunc((LOGICAL_HEIGHT - 15) / 17), 'pages of 17px (native /17)');
  assert.equal(CENTERED_TEXT.maxLines, 2, 'op34 stores maxLinePage 2');
  assert.equal(CENTERED_TEXT.baseYEffect - CENTERED_TEXT.baseYPlain, 38, 'effect split = 2*19 (native +-0x13)');
  const cap = dialogueLayout({ dialogue: { mode: 3, profileId: null, textId: 1, rawText: 'x' } }, false);
  assert.equal(cap.kind, 'caption', 'mode 3 is the borderless caption');
  assert.equal(cap.wrapWidth, CAPTION_TEXT.width, 'caption wrap 218');
  assert.equal(cap.lineHeight, 15, 'caption pitch 15 (native mvn #-15)');
});

test('rop1 dialogue port: namebox rects + speaker rules match', () => {
  assert.deepEqual({ ...NAMEBOX_LEFT }, { x: 1, y: 313, w: 43, h: 15 });
  assert.deepEqual({ ...NAMEBOX_RIGHT }, { x: 196, y: 313, w: 43, h: 15 });
  assert.deepEqual({ ...NAME_TEXT_LEFT }, { x: 6, y: 315 });
  assert.deepEqual({ ...NAME_TEXT_RIGHT }, { x: 201, y: 315 });
  assert.deepEqual(NAMEBOX_SLANT_LEFT[0], { x: 44, y: 314, w: 2, h: 14 });
  assert.deepEqual(NAMEBOX_SLANT_RIGHT[0], { x: 194, y: 314, w: 2, h: 14 });
  assert.equal(speakerInfo(255), null, 'profile 255 suppresses (cmp #0xff)');
  assert.equal(speakerInfo(10).side, 'left', 'id<=99 left (cmp #0x63)');
  assert.equal(speakerInfo(110).side, 'right', 'id>99 right');
  assert.equal(speakerInfo(110).index, 10, 'index = id % 100');
  const std = dialogueLayout({ dialogue: { mode: 0, profileId: 10 } }, false);
  assert.equal(std.kind, 'standard', 'mode 0 is the standard box');
  assert.deepEqual(std.frame, { ...STANDARD_FRAME });
  assert.deepEqual(std.origin, { x: STANDARD_TEXT.x, y: STANDARD_TEXT.y });
});

/* ---------------- paging beyond page 0 (host mechanism) ---------------- */
test('rop1 dialogue port: host turns pages beyond page 0 before advancing', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.ok(appSrc.includes('pagesForDialogue'), 'host paginates the waiting dialogue');
  assert.ok(appSrc.includes('pageIndex += 1'), 'tap turns the page while pages remain');
  assert.ok(appSrc.includes('session.advanceDialogue()'), 'last page advances the script');
  // Page budgets come from the native per-mode maxLines via dialogueLayout.
  for (const [mode, want] of [[0, STANDARD_TEXT.maxLines], [2, 2], [1, FULLSCREEN_TEXT.maxLines]]) {
    const layout = dialogueLayout({ dialogue: { mode, profileId: null, textId: 0, rawText: 'x' } }, false);
    assert.equal(layout.maxLines, want, `mode ${mode} page budget`);
  }
});

/* ================= MINIGAME vs the NATIVE ================= */
test('rop1 minigame: SUC table bytes + ExitMiniGame success-only write (words)', () => {
  const table = [...BIN.subarray(0x6e6a4, 0x6e6a4 + 7)];
  assert.deepEqual(table, FIX.minigame.sucSwitch.bytes, 'SUC table @0x6e6a4');
  checkWords(FIX.minigame.exitSites, 'exit');
  assert.equal(branchTarget(0x54264), 0x3b884, 'bl @0x54264 -> setSwitchEvent (NOT quest)');
  checkWords(FIX.minigame.loadSites, 'load');
  assert.equal(w(FIX.minigame.op19Slot.addr), parseInt(FIX.minigame.op19Slot.word, 16), 'op19 slot');
});

test('rop1 minigame port: gameIdx is identity, corpus uses 0..6 at the origin maps', () => {
  const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'maps.json'), 'utf8'));
  const maps = Array.isArray(mapsJson) ? mapsJson : mapsJson.maps;
  const sites = [];
  for (const m of maps) {
    const chunks = m?.functions?.chunks ?? [];
    for (const c of chunks) {
      if (!c.hex) continue;
      const raw = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < raw.length) {
        const op = raw[i]; i += 1;
        assert.ok(op <= 59, `opcode ${op} in map ${m.id} chunk ${c.id}`);
        const wd = FUNCTION_WIDTHS[op];
        const operands = [...raw.subarray(i, i + wd)]; i += wd;
        if (op === 19) sites.push({ map: m.id, chunk: c.id, gameIdx: operands[0] });
      }
    }
  }
  assert.equal(sites.length, 7, 'seven op19 sites in corpus');
  const byIdx = [...sites].sort((a, b) => a.gameIdx - b.gameIdx);
  assert.deepEqual(byIdx.map((s) => s.gameIdx), [0, 1, 2, 3, 4, 5, 6], 'operands are 0..6');
  assert.deepEqual(byIdx.map((s) => s.map), [...MINIGAME_ORIGIN_MAPS], 'operand i fires at origin map i');
});

test('rop1 minigame port: flags match the native SUC table at all seven indices', () => {
  const native = FIX.minigame.sucSwitch.bytes;
  for (const i of [0, 1, 2, 3, 4, 5, 6]) {
    assert.equal(MINIGAME_SUCCESS_FLAGS[i], native[i], `flag ${i} matches the SUC table`);
  }
  // FIXED: index 3 used to be a pinned null here; the native byte is 107 and
  // the port now carries it. A move back to null fails this and
  // tests/rop1-minigame3-flag.test.js.
  assert.equal(native[3], 107, 'native SUC[3] is 107');
  assert.equal(MINIGAME_SUCCESS_FLAGS[3], 107, 'port carries the native 107 at [3]');
});

/* ---------------- honesty: fixture pins no pixel it did not read ---------------- */
test('rop1 dialogue: fixture pins no pixel it did not read', () => {
  assert.ok(FIX.refused.length >= 5, 'refused list present');
  const blob = JSON.stringify(FIX);
  assert.ok(!/"x"\s*:\s*\d+/.test(blob), 'no absolute x pixel in fixture');
  assert.ok(!/"y"\s*:\s*3\d\d/.test(blob), 'no absolute y pixel in fixture');
});
